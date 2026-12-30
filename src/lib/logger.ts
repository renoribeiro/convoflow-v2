/**
 * Enhanced secure logging utility
 * Provides structured logging with security considerations, performance metrics, and monitoring integration
 */

import { env } from './env';
import { caminhoLimpo } from './logging/caminhoLimpo';
import { limparTextoLivre } from './logging/limparTexto';

/**
 * Envio dos registros para fora do navegador (checkup 2026-12, S11 passo 2):
 * error e warn vão para a função erros-do-site, que grava na tabela
 * erros_do_site (migração 20270102000003). Só no site publicado: em testes e
 * no `npm run dev` nada sai.
 *
 * O logger não sabe chamar a função: quem entrega o envio é o client.ts
 * (`logger.definirEnvio`), porque o client importa o logger e o contrário
 * seria um ciclo.
 *
 * Sai só a lista fechada de RegistroDeErro: o `context` NUNCA sai (ele leva
 * nome de contato, telefone, ids); o caminho sai limpo e o texto livre sem
 * email, telefone, id ou chave. A mesma mensagem na mesma página sai uma vez a
 * cada 10 minutos, e no máximo 20 registros por página. Envio que falha é
 * descartado. A pessoa e a Conta, o servidor tira da sessão.
 *
 * Desligar: chave ERROS_DO_SITE_LIGADO no servidor (na hora, sem publicar) ou
 * REMOTE_ENABLED = false aqui (com publicação).
 */
const REMOTE_ENABLED = true;
const JANELA_DE_REPETICAO_MS = 10 * 60 * 1000;
const MAXIMO_POR_PAGINA = 20;
const MAXIMO_POR_LOTE = 10;

/** O que sai do navegador para a função erros-do-site, e nada além disso. */
export interface RegistroDeErro {
  nivel: 'error' | 'warn';
  categoria: LogCategory;
  mensagem: string;
  erro_nome: string | null;
  erro_mensagem: string | null;
  componente: string | null;
  acao: string | null;
  caminho: string;
}

export type EnvioDeErros = (registros: RegistroDeErro[]) => Promise<unknown>;

type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogCategory = 'auth' | 'api' | 'ui' | 'database' | 'performance' | 'security' | 'business' | 'system';

interface LogEntry {
  level: LogLevel;
  category: LogCategory;
  message: string;
  timestamp: string;
  sessionId?: string;
  userId?: string;
  tenantId?: string;
  requestId?: string;
  context?: Record<string, any>;
  error?: Error;
  performance?: {
    duration?: number;
    memory?: number;
    operation?: string;
  };
  metadata?: {
    userAgent?: string;
    url?: string;
    component?: string;
    action?: string;
  };
}

interface PerformanceMetrics {
  startTime: number;
  operation: string;
  context?: Record<string, any>;
}

interface LoggerConfig {
  enableConsole: boolean;
  enableRemote: boolean;
  enablePerformanceTracking: boolean;
  enableUserTracking: boolean;
  maxLogLevel: LogLevel;
  batchSize: number;
  flushInterval: number;
}

export class EnhancedSecureLogger {
  private sensitiveKeys = [
    'password', 'token', 'key', 'secret', 'apikey', 'api_key',
    'authorization', 'auth', 'credential', 'private', 'confidential',
    'refresh_token', 'access_token', 'session_token', 'jwt', 'bearer',
    // Dado pessoal da nota fiscal (tenant_billing_details): nunca em log.
    'cpf', 'cnpj', 'tax_id', 'cpf_cnpj', 'documento'
  ];

  private config: LoggerConfig;
  private fila: RegistroDeErro[] = [];
  private envio?: EnvioDeErros;
  private vistos = new Map<string, number>();
  private enviadosNaPagina = 0;
  private performanceTrackers = new Map<string, PerformanceMetrics>();
  private sessionId: string;
  private flushTimer?: NodeJS.Timeout;

  constructor(config?: Partial<LoggerConfig>) {
    this.config = {
      enableConsole: !env.isProduction(),
      enableRemote: env.isProduction(),
      enablePerformanceTracking: true,
      enableUserTracking: true,
      maxLogLevel: env.isProduction() ? 'info' : 'debug',
      batchSize: 50,
      flushInterval: 30000, // 30 seconds
      ...config
    };

    this.sessionId = this.generateSessionId();
    this.startFlushTimer();
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private startFlushTimer(): void {
    if (this.config.enableRemote) {
      this.flushTimer = setInterval(() => {
        this.flushLogs();
      }, this.config.flushInterval);
    }
  }

  private getCurrentUser(): { userId?: string; tenantId?: string } {
    if (!this.config.enableUserTracking) {
      return {};
    }

    // Ids da pessoa e da Conta não vão no registro (S11): quem precisar
    // deles no passo 2 pega no servidor, pela sessão.
    return {};
  }

  private getMetadata(): LogEntry['metadata'] {
    return {
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      url: typeof window !== 'undefined' ? caminhoLimpo(window.location.pathname) : undefined
    };
  }

  private shouldLog(level: LogLevel): boolean {
    const levelPriority = { debug: 0, info: 1, warn: 2, error: 3 };
    const maxLevelPriority = levelPriority[this.config.maxLogLevel];
    const currentLevelPriority = levelPriority[level];

    return currentLevelPriority >= maxLevelPriority;
  }

  private async flushLogs(): Promise<void> {
    if (!this.config.enableRemote || !this.envio) return;
    while (this.fila.length > 0) {
      const lote = this.fila.splice(0, MAXIMO_POR_LOTE);
      try {
        await this.envio(lote);
      } catch {
        // Falhou: descarta. Reenviar fazia o lote crescer sem fim (S11).
      }
    }
  }

  /** O registro que sai: lista fechada de campos, sem o context. */
  private paraRegistro(
    level: 'error' | 'warn',
    category: LogCategory,
    message: string,
    error?: Error,
    metadata?: Partial<LogEntry['metadata']>,
  ): RegistroDeErro {
    return {
      nivel: level,
      categoria: category,
      mensagem: limparTextoLivre(message, 300) ?? '(sem mensagem)',
      erro_nome: error?.name ? limparTextoLivre(error.name, 80) : null,
      erro_mensagem: limparTextoLivre(error?.message, 500),
      componente: metadata?.component ? limparTextoLivre(metadata.component, 80) : null,
      acao: metadata?.action ? limparTextoLivre(metadata.action, 80) : null,
      caminho: typeof window !== 'undefined' ? caminhoLimpo(window.location.pathname) : '/',
    };
  }

  /** Junta repetições e segura o teto por página. */
  private podeEnviar(r: RegistroDeErro): boolean {
    if (this.enviadosNaPagina >= MAXIMO_POR_PAGINA) return false;
    const chave = `${r.nivel}|${r.mensagem}|${r.caminho}`;
    const agora = Date.now();
    const ultimo = this.vistos.get(chave);
    if (ultimo !== undefined && agora - ultimo < JANELA_DE_REPETICAO_MS) return false;
    this.vistos.set(chave, agora);
    this.enviadosNaPagina++;
    return true;
  }

  private sanitizeData(data: any): any {
    if (typeof data !== 'object' || data === null) {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map(item => this.sanitizeData(item));
    }

    const sanitized: any = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      const isSensitive = this.sensitiveKeys.some(sensitiveKey => 
        lowerKey.includes(sensitiveKey)
      );

      if (isSensitive) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object') {
        sanitized[key] = this.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  private formatMessage(entry: LogEntry): string {
    const { level, message, timestamp, context, error } = entry;
    
    let formatted = `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    
    if (context && Object.keys(context).length > 0) {
      const sanitizedContext = this.sanitizeData(context);
      formatted += ` | Context: ${JSON.stringify(sanitizedContext)}`;
    }
    
    if (error) {
      formatted += ` | Error: ${error.message}`;
      if (env.isDevelopment() && error.stack) {
        formatted += ` | Stack: ${error.stack}`;
      }
    }
    
    return formatted;
  }

  private log(
    level: LogLevel, 
    category: LogCategory,
    message: string, 
    context?: Record<string, any>, 
    error?: Error,
    performance?: LogEntry['performance'],
    metadata?: Partial<LogEntry['metadata']>
  ): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const { userId, tenantId } = this.getCurrentUser();
    const requestId = this.generateRequestId();

    const entry: LogEntry = {
      level,
      category,
      message,
      timestamp: new Date().toISOString(),
      sessionId: this.sessionId,
      userId,
      tenantId,
      requestId,
      context: context ? this.sanitizeData(context) : undefined,
      error,
      performance,
      metadata: {
        ...this.getMetadata(),
        ...metadata
      }
    };

    // Console logging
    if (this.config.enableConsole) {
      const formattedMessage = this.formatMessage(entry);
      switch (level) {
        case 'debug':
          console.debug(formattedMessage);
          break;
        case 'info':
          console.info(formattedMessage);
          break;
        case 'warn':
          console.warn(formattedMessage);
          break;
        case 'error':
          console.error(formattedMessage);
          break;
      }
    }

    // Envio para a função erros-do-site: só error e warn, campos fechados.
    if (this.config.enableRemote && (level === 'error' || level === 'warn')) {
      const registro = this.paraRegistro(level, category, message, error, metadata);
      if (this.podeEnviar(registro)) {
        this.fila.push(registro);
        if (level === 'error' || this.fila.length >= this.config.batchSize) {
          void this.flushLogs();
        }
      }
    }
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  // Basic logging methods
  debug(message: string, context?: Record<string, any>, metadata?: Partial<LogEntry['metadata']>): void {
    this.log('debug', 'system', message, context, undefined, undefined, metadata);
  }

  info(message: string, context?: Record<string, any>, metadata?: Partial<LogEntry['metadata']>): void {
    this.log('info', 'system', message, context, undefined, undefined, metadata);
  }

  warn(message: string, context?: Record<string, any>, metadata?: Partial<LogEntry['metadata']>): void {
    this.log('warn', 'system', message, context, undefined, undefined, metadata);
  }

  error(message: string, context?: Record<string, any>, error?: Error, metadata?: Partial<LogEntry['metadata']>): void {
    this.log('error', 'system', message, context, error, undefined, metadata);
  }

  // Category-specific logging methods
  auth(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'auth', message, context, error);
  }

  api(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'api', message, context, error);
  }

  ui(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'ui', message, context, error);
  }

  database(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'database', message, context, error);
  }

  security(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'security', message, context, error);
  }

  business(level: LogLevel, message: string, context?: Record<string, any>, error?: Error): void {
    this.log(level, 'business', message, context, error);
  }

  // Performance tracking methods
  startPerformanceTracking(operation: string, context?: Record<string, any>): string {
    if (!this.config.enablePerformanceTracking) {
      return '';
    }

    const trackerId = `perf_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    this.performanceTrackers.set(trackerId, {
      startTime: performance.now(),
      operation,
      context
    });

    return trackerId;
  }

  endPerformanceTracking(trackerId: string, additionalContext?: Record<string, any>): void {
    if (!this.config.enablePerformanceTracking || !trackerId) {
      return;
    }

    const tracker = this.performanceTrackers.get(trackerId);
    if (!tracker) {
      return;
    }

    const duration = performance.now() - tracker.startTime;
    const memory = (performance as any).memory?.usedJSHeapSize;

    this.log('info', 'performance', `Performance: ${tracker.operation}`, {
      ...tracker.context,
      ...additionalContext
    }, undefined, {
      duration,
      memory,
      operation: tracker.operation
    });

    this.performanceTrackers.delete(trackerId);
  }

  // Convenience methods for common scenarios
  apiError(endpoint: string, error: Error, context?: Record<string, any>): void {
    this.api('error', `API Error at ${endpoint}`, {
      endpoint,
      ...context
    }, error);
  }

  authError(message: string, context?: Record<string, any>): void {
    this.auth('error', message, context);
  }

  authSuccess(message: string, context?: Record<string, any>): void {
    this.auth('info', message, context);
  }

  uiError(component: string, error: Error, context?: Record<string, any>): void {
    this.ui('error', `UI Error in ${component}`, {
      component,
      ...context
    }, error);
  }

  securityAlert(message: string, context?: Record<string, any>): void {
    this.security('warn', `Security Alert: ${message}`, context);
  }

  businessEvent(event: string, context?: Record<string, any>): void {
    this.business('info', `Business Event: ${event}`, context);
  }

  // Utility methods
  /** Quem sabe chamar a função erros-do-site (o client.ts) entrega aqui. */
  definirEnvio(envio: EnvioDeErros): void {
    this.envio = envio;
    if (this.fila.length > 0) void this.flushLogs();
  }

  async flush(): Promise<void> {
    await this.flushLogs();
  }

  destroy(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flushLogs();
  }

  getSessionId(): string {
    return this.sessionId;
  }

  updateConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

// Performance tracker interface
interface PerformanceTracker {
  startTime: number;
  operation: string;
  context?: Record<string, any>;
}

// Create and export a global logger instance
export const logger = new EnhancedSecureLogger({
  enableConsole: import.meta.env.DEV,
  enableRemote: REMOTE_ENABLED && import.meta.env.PROD,
  enablePerformanceTracking: true,
  enableUserTracking: false,
  maxLogLevel: import.meta.env.DEV ? 'debug' : 'info',
  batchSize: 10,
  flushInterval: 30000, // 30 seconds
});

// Export logger instance as default
export default logger;

// Cleanup on page unload
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    logger.destroy();
  });
}

// Export types
export type { LogLevel, LogEntry, LogCategory, LoggerConfig, PerformanceMetrics };