# Esquemas oficiais da DPS (NFS-e Nacional)

Cópias **sem nenhuma alteração** dos arquivos `.xsd` da versão 1.01, para os
testes validarem localmente a DPS que `api/_lib/nfse/dps.js` monta. Nada aqui é
dado real.

| Pasta | Pacote oficial | Leiaute da DPS |
|---|---|---|
| `producao-20260209/` | `esquemas-xsd-v1.01-20260209.zip`, pasta `Schemas/1.01/` (sha256 do zip `e7935cbd9470527c6cc32984c1b2263e614183bf0139ce2733eaaed2de9a8072`) — https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.01-20260209.zip | `v101` |
| `restrita-20261124/` | `esquemas-xsd-producao-restrita-20261124.zip` (sha256 do zip `1ca83c1a7929f6d5684c9a17700fe3d3a375e4ea12b7ccb832bfc369768902c0`) — https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/producao-restrita/esquemas-xsd-producao-restrita-20261124.zip | `nt009` |

`src/lib/nfse/leiauteDps.test.ts` confere o sha256 de cada arquivo, e o
`.gitattributes` marca a pasta como `-text` para o Git não trocar o fim de linha.

O validador dos testes é o libxml2 (`xmllint-wasm`), que segue a especificação
do XSD à risca: nela `^` e `$` são caracteres comuns, não âncoras. Os esquemas
do governo escrevem alguns padrões como `^...$` (o validador da Sefin lê como
âncora). Por isso o teste tira esse `^` do começo e esse `$` do fim de cada
`pattern` **em memória**; os arquivos daqui continuam idênticos aos oficiais.

Pacote novo do governo: crie outra pasta com a data do pacote, copie os `.xsd`
sem mexer, ponha os sha256 no teste e uma linha nesta tabela.
