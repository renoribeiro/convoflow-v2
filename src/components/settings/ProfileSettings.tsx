import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useSupabaseQuerySingle } from '@/hooks/useSupabaseQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant } from '@/contexts/TenantContext';
import { toast } from 'sonner';
import { Camera, Save } from 'lucide-react';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';

export function ProfileSettings() {
  const { user } = useAuth();
  // Na tela própria (/dashboard/profile) o "Perfil" é o título principal; dentro
  // de Configurações a página já tem o seu (T30).
  const nivel = useLocation().pathname.replace(/\/+$/, '') === '/dashboard/profile' ? 'h1' : 'h3';
  const { refreshTenant } = useTenant();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Buscar dados do perfil (um único registro) somente quando houver usuário
  const leituraPerfil = useSupabaseQuerySingle({
    table: 'profiles',
    select: '*',
    filters: [{ column: 'user_id', operator: 'eq', value: user?.id }],
    enabled: !!user?.id,
    // select '*': a linha inteira de profiles, conferida com o banco.
  }) as unknown as UseQueryResult<Tables<'profiles'>>;
  const { data: profile, isLoading, refetch } = leituraPerfil;

  // Mutação para atualizar perfil
  const updateProfileMutation = useSupabaseMutation({
    table: 'profiles',
    operation: 'update',
    onSuccess: () => {
      toast.success('Perfil salvo.');
      // Recarregar dados do formulário e do cabeçalho. Silencioso: sem ele o
      // painel inteiro virava um carregando e a tela voltava do zero.
      refetch();
      void refreshTenant({ silent: true, perfil: true });
    },
    onError: (error) => {
      toast.error(`Não foi possível salvar o perfil. ${motivoDoErro(error)}`);
    }
  });

  // Preencher campos quando os dados do perfil carregarem
  useEffect(() => {
    if (profile) {
      setFirstName(profile.first_name || '');
      setLastName(profile.last_name || '');
      // Email vem do Auth e é somente leitura aqui
      setEmail(user?.email || '');
      setPhone(profile.phone || '');
      setAvatarUrl(profile.avatar_url || '');
    }
  }, [profile, user?.email]);

  const handleSave = () => {
    if (!user?.id) return;

    updateProfileMutation.mutate({
      // Enviar somente campos existentes na tabela profiles
      data: {
        first_name: firstName,
        last_name: lastName,
        phone: phone,
        avatar_url: avatarUrl,
      },
      // Atualizar apenas o registro do usuário logado
      options: {
        filter: { column: 'user_id', operator: 'eq', value: user.id }
      }
    });
  };

  const getInitials = () => {
    const f = firstName?.trim()?.charAt(0) || '';
    const l = lastName?.trim()?.charAt(0) || '';
    const initials = `${f}${l}`.toUpperCase();
    return initials || 'U';
  };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validar tamanho do arquivo (máximo 1MB)
      if (file.size > 1024 * 1024) {
        toast.error('Arquivo muito grande. Máximo 1MB.');
        return;
      }

      // Validar tipo do arquivo
      if (!file.type.startsWith('image/')) {
        toast.error('Por favor, selecione uma imagem válida.');
        return;
      }

      // Criar URL temporária para preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setAvatarUrl(e.target?.result as string);
        toast.success('Imagem carregada! Clique em "Salvar Alterações" para confirmar.');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle as={nivel}>Perfil</CardTitle>
          <CardDescription>Carregando informações do perfil...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  // Perfil que não carregou: sem formulário vazio e sem "Salvar Alterações",
  // que gravaria nome e telefone em branco por cima (lote E do checkup 2026-12).
  if (falhouSemDado(leituraPerfil)) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-1.5">
            <CardTitle as={nivel}>Perfil</CardTitle>
            <FeatureHelp helpKey="page:settings-profile" />
          </div>
        </CardHeader>
        <CardContent>
          <ErroAoCarregar
            compacto
            oQue="seu perfil"
            erro={leituraPerfil.error}
            tentando={leituraPerfil.isFetching}
            onTentarDeNovo={() => void refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        {/* A ajuda mora aqui (e não na aba de Configurações) porque este mesmo
            componente atende a aba "Perfil" e a rota /dashboard/profile. */}
        <div className="flex items-center gap-1.5">
          <CardTitle as={nivel}>Perfil</CardTitle>
          <FeatureHelp helpKey="page:settings-profile" />
        </div>
        <CardDescription>
          Gerencie suas informações pessoais e preferências de conta
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Avatar Section */}
        <div className="flex items-center space-x-4">
          <Avatar className="h-20 w-20">
            <AvatarImage src={avatarUrl} alt="Avatar" />
            <AvatarFallback className="text-lg">
              {getInitials()}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
            <Button variant="outline" size="sm" onClick={handleAvatarClick} data-tour="perfil-foto">
              <Camera className="h-4 w-4 mr-2" />
              Alterar Foto
            </Button>
            <p className="text-sm text-muted-foreground">
              JPG, GIF ou PNG. Máximo 1MB.
            </p>
          </div>
        </div>

        {/* Personal Information */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="firstName">Nome</Label>
            <Input
              id="firstName"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Seu nome"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">Sobrenome</Label>
            <Input
              id="lastName"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Seu sobrenome"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="email">Email</Label>
            <DicaDoCampo rotulo="Email" texto="É o seu login e não muda por aqui. Para trocar, escreva para contato@convoflow.com.br." />
          </div>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            disabled
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">Telefone</Label>
          <Input
            id="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(11) 99999-9999"
          />
        </div>

        <div className="flex justify-end">
          <Button 
            onClick={handleSave}
            disabled={updateProfileMutation.isPending}
          >
            <Save className="h-4 w-4 mr-2" />
            {updateProfileMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}