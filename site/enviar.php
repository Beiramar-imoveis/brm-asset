<?php
/**
 * Recebe os formulários do site e envia por e-mail para a equipe da BRM Asset.
 *
 * Formulários atendidos (campo "formulario"):
 *   contato    → página Contato ("Envie sua mensagem")
 *   newsletter → página inicial ("Receba relatórios, análises e avisos…")
 *   fundo      → páginas dos fundos ("Fique por dentro")
 *
 * O envio usa a função mail() do PHP da própria hospedagem (Hostinger), sem
 * serviço de terceiros. O remetente precisa ser uma conta de e-mail do domínio
 * brmasset.com.br; o e-mail de quem preencheu vai no "Responder para".
 */

declare(strict_types=1);

const DESTINO   = 'ri@brmasset.com.br';
const REMETENTE = 'ri@brmasset.com.br';
const NOME_SITE = 'Site BRM Asset';

// Limite de envios por visitante: 5 a cada 10 minutos.
const LIMITE_ENVIOS = 5;
const JANELA_SEGUNDOS = 600;

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$querJson = str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json');

function responder(bool $ok, string $erro = '', int $status = 200): never
{
    global $querJson;
    if ($querJson) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'erro' => $erro], JSON_UNESCAPED_UNICODE);
        exit;
    }
    // Sem JavaScript: volta para a página de origem com o resultado no endereço.
    $volta = '/';
    $ref = $_SERVER['HTTP_REFERER'] ?? '';
    if ($ref !== '' && parse_url($ref, PHP_URL_HOST) === host_do_site()) {
        $volta = (string) (parse_url($ref, PHP_URL_PATH) ?: '/');
    }
    header('Location: ' . $volta . ($ok ? '?enviado=1' : '?erro=1'), true, 303);
    exit;
}

function host_do_site(): string
{
    return strtolower((string) preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
}

/** Texto de uma linha, sem quebras (evita injeção de cabeçalhos) e com tamanho máximo. */
function linha(string $campo, int $max): string
{
    $v = trim((string) ($_POST[$campo] ?? ''));
    $v = (string) preg_replace('/[\r\n\t]+/', ' ', $v);
    return mb_substr($v, 0, $max);
}

/** Nome para cabeçalho de e-mail, sempre codificado: nunca é lido como outro cabeçalho. */
function nome_cabecalho(string $nome): string
{
    return '=?UTF-8?B?' . base64_encode($nome) . '?=';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    responder(false, 'metodo', 405);
}

// Só aceita envios feitos a partir do próprio site.
$origem = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
if ($origem !== '' && strtolower((string) parse_url($origem, PHP_URL_HOST)) !== host_do_site()) {
    responder(false, 'origem', 403);
}

// Campo isca: invisível para pessoas, preenchido por robôs. Finge sucesso.
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    responder(true);
}

// Limite de envios por endereço IP (guardado só como hash, por 10 minutos).
$pasta = sys_get_temp_dir() . '/brm-formularios';
if (!is_dir($pasta)) {
    @mkdir($pasta, 0700, true);
}
$arquivo = $pasta . '/' . hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|brm') . '.json';
$agora = time();
$envios = is_file($arquivo) ? (json_decode((string) @file_get_contents($arquivo), true) ?: []) : [];
$envios = array_values(array_filter($envios, fn($t) => is_int($t) && $t > $agora - JANELA_SEGUNDOS));
if (count($envios) >= LIMITE_ENVIOS) {
    responder(false, 'limite', 429);
}

$formulario = linha('formulario', 20);
$nome       = linha('nome', 120);
$email      = linha('email', 160);
$telefone   = linha('telefone', 40);
$perfil     = linha('perfil', 60);
$fundo      = linha('fundo', 60);
$mensagem   = mb_substr(trim((string) ($_POST['mensagem'] ?? '')), 0, 5000);
$consentiu  = isset($_POST['consentimento']);

$emailValido = filter_var($email, FILTER_VALIDATE_EMAIL) !== false;

switch ($formulario) {
    case 'contato':
        if ($nome === '' || !$emailValido || $perfil === '' || $mensagem === '' || !$consentiu) {
            responder(false, 'campos', 422);
        }
        $assunto = 'Novo contato pelo site — ' . $perfil . ' — ' . $nome;
        $titulo  = 'Nova mensagem enviada pela página Contato.';
        break;
    case 'newsletter':
        if (!$emailValido || !$consentiu) {
            responder(false, 'campos', 422);
        }
        $assunto = 'Novo cadastro para receber relatórios e avisos — ' . ($nome !== '' ? $nome : $email);
        $titulo  = 'Novo cadastro na página inicial para receber relatórios, análises e avisos sobre novas ofertas.';
        break;
    case 'fundo':
        if (!$emailValido || !$consentiu || $fundo === '') {
            responder(false, 'campos', 422);
        }
        $assunto = 'Nova inscrição para atualizações do ' . $fundo . ' — ' . $email;
        $titulo  = 'Nova inscrição para receber as atualizações do ' . $fundo . '.';
        break;
    default:
        responder(false, 'formulario', 400);
}

date_default_timezone_set('America/Sao_Paulo');
$pagina = (string) (parse_url($_SERVER['HTTP_REFERER'] ?? '', PHP_URL_PATH) ?: '—');

$linhas = [$titulo, ''];
if ($nome !== '')     { $linhas[] = 'Nome: ' . $nome; }
$linhas[] = 'E-mail: ' . $email;
if ($telefone !== '') { $linhas[] = 'Telefone: ' . $telefone; }
if ($perfil !== '')   { $linhas[] = ($formulario === 'contato' ? 'Tipo de contato: ' : 'Perfil: ') . $perfil; }
if ($fundo !== '')    { $linhas[] = 'Fundo: ' . $fundo; }
if ($mensagem !== '') { $linhas[] = ''; $linhas[] = 'Mensagem:'; $linhas[] = $mensagem; }
$linhas[] = '';
$linhas[] = '—';
$linhas[] = 'Consentimento com a Política de Privacidade: sim';
$linhas[] = 'Página: ' . $pagina;
$linhas[] = 'Data: ' . date('d/m/Y H:i') . ' (horário de Brasília)';
$linhas[] = 'Para responder, use "Responder" no seu e-mail: a resposta vai direto para ' . $email . '.';
$corpo = implode("\r\n", $linhas);

$cabecalhos = [
    'From: ' . nome_cabecalho(NOME_SITE) . ' <' . REMETENTE . '>',
    'Reply-To: ' . ($nome !== '' ? nome_cabecalho($nome) . ' ' : '') . '<' . $email . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'X-Mailer: BRM Asset site',
];

$enviado = mail(
    DESTINO,
    mb_encode_mimeheader('[Site BRM Asset] ' . $assunto, 'UTF-8'),
    $corpo,
    implode("\r\n", $cabecalhos),
    '-f' . REMETENTE
);

if (!$enviado) {
    responder(false, 'envio', 500);
}

$envios[] = $agora;
@file_put_contents($arquivo, json_encode($envios), LOCK_EX);
responder(true);
