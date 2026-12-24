/**
 * MCP client's words in Brazilian Portuguese (Integrations: installing, setting
 * up and connecting one, its own screen, and "Pode usar" over the composer):
 * the keys `hosts/web/WORDS.md` lists, `mcpClient.*`.
 */
import type { Words } from "../words.ts";

export const mcpClient: Words = {
  "mcpClient.integrations": "Integrações",
  "mcpClient.integrationsNote":
    "Apps que seus agentes usam: instalados para todos, para um espaço ou conectados com a sua própria conta.",
  "mcpClient.personal": "Pessoal",
  "mcpClient.everyone": "Todos na sua organização",

  "mcpClient.stateReady": "Pronto",
  "mcpClient.stateReadyAs": "Pronto · como {name}",
  "mcpClient.stateReadyAsYou": "Pronto · como você",
  "mcpClient.stateNeedsYou": "Precisa de você",
  "mcpClient.stateNeedsSetup": "Precisa de configuração",
  "mcpClient.stateSignIn": "Entrar de novo",
  "mcpClient.stateWaitingManager": "Aguardando um gestor",
  "mcpClient.stateWaitingAdmin": "Aguardando um administrador",
  "mcpClient.waitingManagerNote":
    "Um gestor deste espaço configura. Até lá, os agentes não podem usá-la.",
  "mcpClient.waitingAdminNote":
    "Os administradores da sua organização configuram ou aprovam. Até lá, os agentes não podem usá-la.",
  "mcpClient.needsSetupNote":
    "Precisa de um cliente próprio, registrado no servidor de login dela, antes que alguém possa entrar.",

  "mcpClient.modeEach": "Cada pessoa entra",
  "mcpClient.modeEachLets": "Cada um conecta a própria conta. Os agentes agem como quem pediu.",
  "mcpClient.modeSpace": "Uma conta para o espaço",
  "mcpClient.modeSpaceLets":
    "Um gestor conecta uma conta de equipe ou de bot uma vez. Os agentes de todos aqui a usam.",
  "mcpClient.modeNone": "Sem login",
  "mcpClient.modeNoneLets":
    "Para apps que respondem a qualquer um, como uma busca pública. Ninguém entra.",

  "mcpClient.connect": "Conectar",
  "mcpClient.connectForSpace": "Conectar para o espaço",
  "mcpClient.turnOn": "Ativar",
  "mcpClient.setUp": "Configurar",
  "mcpClient.signInAgain": "Entrar de novo",
  "mcpClient.finishSignIn": "Concluir login",
  "mcpClient.install": "Instalar",
  "mcpClient.installForEveryone": "Instalar para todos",
  "mcpClient.connectApp": "Conectar um app",
  "mcpClient.checkTools": "Buscar ferramentas novas",
  "mcpClient.disconnect": "Desconectar",
  "mcpClient.uninstall": "Desinstalar",
  "mcpClient.editSetup": "Alterar configuração",
  "mcpClient.cancel": "Cancelar",
  "mcpClient.save": "Salvar",
  "mcpClient.done": "Pronto",
  "mcpClient.tryAgain": "Tentar de novo",
  "mcpClient.open": "Abrir {name}",
  "mcpClient.moreFor": "Mais para {name}",

  "mcpClient.search": "Buscar integrações",
  "mcpClient.noMatch": "Nada corresponde a “{words}”.",
  "mcpClient.emptySpaceTitle": "Nenhuma integração neste espaço ainda",
  "mcpClient.emptySpaceManager":
    "Instale os apps com que este espaço trabalha. Escolha se cada pessoa entra, se o espaço compartilha uma conta ou se ninguém entra.",
  "mcpClient.emptySpaceMember":
    "Um gestor deste espaço instala as integrações. Os seus próprios apps, do Perfil, também funcionam aqui.",
  "mcpClient.emptyMineTitle": "Conecte os apps em que você trabalha",
  "mcpClient.emptyMine":
    "Linear, Notion, as ferramentas da sua empresa: conecte um app e seus agentes podem consultar e fazer o trabalho nele, como você.",
  "mcpClient.emptyOrgTitle": "Nada instalado para todos ainda",
  "mcpClient.emptyOrgAdmin":
    "Instale os apps que todo espaço deve ter. Cada pessoa ainda entra com a própria conta, a menos que ninguém precise.",
  "mcpClient.emptyOrgMember":
    "Os administradores da sua organização instalam integrações para todos.",
  "mcpClient.orgIntro":
    "Integrações para todos na sua organização, em todos os espaços. Só os donos e administradores mudam estas.",
  "mcpClient.spaceIntro": "O que os agentes daqui podem usar, e como quem.",
  "mcpClient.personalTitle": "O Pessoal usa as suas próprias contas",
  "mcpClient.personalNote":
    "Não há nada para instalar aqui: é só você. Suas contas ficam em Perfil → Caixa de ferramentas e funcionam aqui e em qualquer espaço que instale a integração.",
  "mcpClient.openAccounts": "Abrir as suas contas",
  "mcpClient.mineIntro":
    "As suas contas, e o que está instalado para todos. Só as suas conversas usam o seu login.",
  "mcpClient.loadFailed": "Não foi possível carregar as integrações. Tente de novo daqui a pouco.",
  "mcpClient.couldntLoad": "Não carregou",
  "mcpClient.inSpace": "Em {space}",
  "mcpClient.toolsOn": "{on} de {count} ferramentas ativas",
  "mcpClient.noTools": "Nenhuma ferramenta listada",

  "mcpClient.tools": "Ferramentas",
  "mcpClient.toolUse": "{name}: deixar os agentes usarem",
  "mcpClient.readsOnly": "Só lê",
  "mcpClient.changesThings": "Pode mudar coisas · pergunta antes",
  "mcpClient.address": "Endereço",
  "mcpClient.howUsed": "Como é usada",
  "mcpClient.account": "Conta",
  "mcpClient.notFound": "Essa integração não está mais aqui.",
  "mcpClient.reasonRevoked": "{name} encerrou este login. Entre de novo para continuar usando.",
  "mcpClient.reasonExpired":
    "O login de {name} expirou e não se renova sozinho. Entre de novo para continuar usando.",
  "mcpClient.reasonChanged":
    "O endereço ou o cliente de {name} mudou. Entre de novo para continuar usando.",
  "mcpClient.reasonSignedOut": "{name} quer um login antes que os agentes possam usá-lo.",

  "mcpClient.allowedTitle": "O que você deixa os agentes fazerem sem perguntar",
  "mcpClient.allowedUse": "{agent} pode usar {tool}",
  "mcpClient.allowedAlways": "em qualquer conversa",
  "mcpClient.allowedThread": "em uma conversa",
  "mcpClient.allowedRoutine": "quando a sua rotina roda",
  "mcpClient.takeBack": "Retirar",
  "mcpClient.wantsToUse": "{agent} quer usar {tool} em {app}",
  "mcpClient.inSideThread": "em uma conversa paralela",
  "mcpClient.wouldGive": "O que enviaria",

  "mcpClient.agentApps": "Integrações",
  "mcpClient.agentAppsChange": "Mudar",
  "mcpClient.agentAppsAll": "Todas as que a pessoa para quem ele trabalha conectou",
  "mcpClient.agentAppsListed": "Só estas",
  "mcpClient.agentAppsNone": "Nenhuma: ele não usa integrações.",
  "mcpClient.agentAppsNothing": "Nada instalado aqui ainda.",
  "mcpClient.agentAppsElsewhere": {
    one: "E {count} que você não vê.",
    other: "E {count} que você não vê.",
  },
  "mcpClient.agentOutside":
    "Este agente veio de fora: usa só o que está listado aqui e não alcança o espaço Pessoal de ninguém nem computador algum.",

  "mcpClient.connected": "Conectado",
  "mcpClient.connectedNote":
    "Os agentes já podem usar as ferramentas dele. Desative as que você prefere que não usem.",
  "mcpClient.signInFailed": "Esse login não terminou",
  "mcpClient.signInFailedNote":
    "Nada foi conectado. Tente de novo e escolha Permitir na página do app.",
  "mcpClient.pendingNote":
    "Sua organização aprova integrações novas antes. Está aguardando um administrador; dá para conectar assim que ele aprovar.",
  "mcpClient.failedAction": "Não deu certo. Tente de novo.",
  "mcpClient.unsafeSignIn": "Esse app enviou um endereço de login que não é seguro abrir.",

  "mcpClient.installTitle": "Instalar uma integração",
  "mcpClient.installForEveryoneTitle": "Instalar para todos",
  "mcpClient.connectTitle": "Conectar um app",
  "mcpClient.connectNote": "Você entra na própria página do app. Sua senha nunca vem para cá.",
  "mcpClient.installNote":
    "O endereço é o do servidor MCP dela. Escolha como as pessoas a usam; dá para mudar depois.",
  "mcpClient.serverAddress": "Endereço do servidor",
  "mcpClient.serverAddressHint": "O endereço MCP do app, como https://mcp.linear.app/mcp",
  "mcpClient.name": "Nome",
  "mcpClient.nameHint": "Como você e seus agentes a chamam. Opcional.",
  "mcpClient.apiKey": "Usa uma chave de API em vez de login",
  "mcpClient.apiKeyField": "Chave de API",
  "mcpClient.keyTitle": "Conectar {name} com sua chave",
  "mcpClient.keyNote": "Ele usa uma chave de API. Crie uma no app e cole aqui.",
  "mcpClient.signInInstead": "Entrar com a conta",
  "mcpClient.sealedHint": "Guardada lacrada; ninguém a vê de novo, nem os agentes.",
  "mcpClient.continueSignIn": "Continuar para entrar",
  "mcpClient.advanced": "Avançado: seu próprio cliente OAuth",
  "mcpClient.advancedNote":
    "Para um app que não registra apps de fora sozinho, como o Google Workspace. Crie um cliente OAuth (um aplicativo web) no console de desenvolvedor dele, com esta URI de redirecionamento:",
  "mcpClient.installedNote":
    "{name} está instalada. Cada pessoa para quem ela é já pode conectar a própria conta.",
  "mcpClient.turnedOnNote": "{name} está ativa: os agentes já podem usá-la.",
  "mcpClient.notAddress": "Isso não é um endereço web. Ele começa com https://",
  "mcpClient.useHttps": "Use o endereço https:// do app.",
  "mcpClient.installFailed":
    "Não foi possível instalar. Confira o endereço e se é um servidor MCP.",

  "mcpClient.setupTitle": "Configurar {name}",
  "mcpClient.setupNote":
    "Crie um cliente OAuth (um aplicativo web) no console de desenvolvedor do app, com esta URI de redirecionamento. Mudá-lo desconecta todos de {name} até entrarem de novo.",
  "mcpClient.setupNoClients":
    "Este app não registra apps de fora sozinho. Configure-o antes com um cliente seu.",
  "mcpClient.clientId": "ID do cliente",
  "mcpClient.clientIdHint": "Seu próprio cliente OAuth. Deixe vazio para o app decidir.",
  "mcpClient.clientSecret": "Segredo do cliente",
  "mcpClient.clientSecretSaved": "Há um salvo, que nunca é mostrado. Deixe vazio para mantê-lo.",
  "mcpClient.saved": "Salvo",
  "mcpClient.copy": "Copiar",

  "mcpClient.disconnectTitle": "Desconectar {name}?",
  "mcpClient.disconnectMine":
    "Seus agentes deixam de usá-la, e o seu login é apagado. Dá para conectar de novo quando quiser.",
  "mcpClient.disconnectShared":
    "Os agentes de todos aqui deixam de usá-la, e o login dela é apagado. Dá para conectar de novo quando quiser.",
  "mcpClient.uninstallTitle": "Desinstalar {name}?",
  "mcpClient.uninstallNote":
    "Remove a integração, a configuração e todos os logins nela, de todos. Os agentes deixam de usá-la. Instale de novo para usar.",

  "mcpClient.policyTitle": "Integrações próprias dos espaços",
  "mcpClient.policyHint": "Se os gestores de um espaço instalam integrações para o espaço deles.",
  "mcpClient.policyApproval": "Um administrador aprova cada uma antes",
  "mcpClient.policyAllowed": "Os gestores dos espaços instalam livremente",
  "mcpClient.policyOff": "Desligado: só o que está instalado para todos",
  "mcpClient.waitingYes": "Aguardando a sua aprovação",
  "mcpClient.askedBy": "{name} pediu, para {space}",
  "mcpClient.existingNote":
    "Conectada antes das integrações instaladas: funciona até você aprovar ou recusar.",
  "mcpClient.approve": "Aprovar",
  "mcpClient.decline": "Recusar",

  "mcpClient.canUse": { one: "Pode usar {count}", other: "Pode usar {count}" },
  "mcpClient.needYou": { one: "+{count} precisa de você", other: "+{count} precisam de você" },
  "mcpClient.canUseTitle": "O que os agentes podem usar",
  "mcpClient.canUseTitleIn": "O que os agentes podem usar em {space}",
  "mcpClient.canUseNote":
    "Para esta mensagem: as integrações e habilidades daqui, e como quem cada uma age.",
  "mcpClient.canUseSearch": "Buscar o que os agentes podem usar",
  "mcpClient.skills": "Habilidades",
  "mcpClient.connectChip": "{name} · conectar",
  "mcpClient.chipAs": "{name} · {as}",
  "mcpClient.you": "você",
  "mcpClient.connectYours": "Conectar a sua conta",
};
