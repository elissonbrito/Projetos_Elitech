import { ErroDeDominio, exigir, textoPreenchido } from "./erros";

/**
 * Cofre de senhas dos clientes (Wi-Fi, gravador, roteador, câmeras…).
 * Criptografia de ponta a ponta no aparelho (Web Crypto, padrão do navegador):
 * - uma CHAVE DE DADOS aleatória (AES-GCM 256) cifra cada senha;
 * - a chave de dados é guardada embrulhada por uma chave derivada da SENHA MESTRA (PBKDF2-SHA256, 600 mil iterações)
 *   e, à parte, pelo CÓDIGO DE RECUPERAÇÃO (mostrado uma vez só);
 * - cada segredo leva "organização|id" como dado associado: copiar a cifra para outro registro não funciona.
 * Nuvem e aparelho só guardam texto cifrado; sem a senha mestra ninguém lê (nem a Elitech, nem o Supabase).
 */
export const ITERACOES = 600_000;
export const TAMANHO_MINIMO_SENHA = 10;

export interface Cifrado { iv: string; dados: string }

export interface ChaveCofre {
  tipo: "chave";
  id: string;
  organizacaoId: string;
  iteracoes: number;
  salSenha: string;
  porSenha: Cifrado;
  salRecuperacao: string;
  porRecuperacao: Cifrado;
  criadoEm: string;
  atualizadoEm: string;
}

export interface SegredoCifrado {
  tipo: "segredo";
  id: string;
  organizacaoId: string;
  clienteId: string;
  localId?: string;
  ativoId?: string;
  conteudo: Cifrado;
  criadoEm: string;
  atualizadoEm: string;
}

export type RegistroCofre = ChaveCofre | SegredoCifrado;

export interface ConteudoSegredo { rotulo: string; usuario: string; senha: string; endereco: string; observacoes: string }

export const idDaChave = (organizacaoId: string) => `cofre-${organizacaoId}`;

// ---------- utilidades ----------
const subtle = () => globalThis.crypto.subtle;
const aleatorio = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const texto = new TextEncoder();
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I

export function novoCodigoRecuperacao(): string {
  const b = aleatorio(24);
  const s = Array.from(b, (x) => ALFABETO[x % 32]).join("");
  return s.match(/.{4}/g)!.join("-");
}
const normalizarCodigo = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/.{1,4}/g)?.join("-") ?? "";

async function derivar(segredo: string, sal: Uint8Array, iteracoes: number): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", texto.encode(segredo), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iteracoes }, base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}
async function embrulhar(chave: CryptoKey, kek: CryptoKey): Promise<Cifrado> {
  const iv = aleatorio(12);
  return { iv: b64(iv), dados: b64(await subtle().wrapKey("raw", chave, kek, { name: "AES-GCM", iv })) };
}
async function desembrulhar(c: Cifrado, kek: CryptoKey, extraivel: boolean): Promise<CryptoKey | undefined> {
  try {
    return await subtle().unwrapKey("raw", deB64(c.dados), kek, { name: "AES-GCM", iv: deB64(c.iv) }, { name: "AES-GCM", length: 256 }, extraivel, ["encrypt", "decrypt"]);
  } catch {
    return undefined; // GCM autentica: senha errada = falha
  }
}

function validarSenhaMestra(senha: string) {
  exigir(senha.length >= TAMANHO_MINIMO_SENHA, "COFRE_SENHA_FRACA", `A senha mestra precisa de ao menos ${TAMANHO_MINIMO_SENHA} caracteres. Use uma frase.`);
}

// ---------- chave ----------
export async function criarChave(organizacaoId: string, senha: string, agora: Date, iteracoes = ITERACOES) {
  validarSenhaMestra(senha);
  const chaveDados = await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const codigo = novoCodigoRecuperacao();
  const [salSenha, salRecuperacao] = [aleatorio(16), aleatorio(16)];
  const quando = agora.toISOString();
  const registro: ChaveCofre = {
    tipo: "chave", id: idDaChave(organizacaoId), organizacaoId, iteracoes,
    salSenha: b64(salSenha), porSenha: await embrulhar(chaveDados, await derivar(senha, salSenha, iteracoes)),
    salRecuperacao: b64(salRecuperacao), porRecuperacao: await embrulhar(chaveDados, await derivar(normalizarCodigo(codigo), salRecuperacao, iteracoes)),
    criadoEm: quando, atualizadoEm: quando,
  };
  return { registro, codigo, chave: (await desembrulhar(registro.porSenha, await derivar(senha, salSenha, iteracoes), false))! };
}

export async function abrirComSenha(r: ChaveCofre, senha: string, extraivel = false): Promise<CryptoKey> {
  const k = await desembrulhar(r.porSenha, await derivar(senha, deB64(r.salSenha), r.iteracoes), extraivel);
  if (!k) throw new ErroDeDominio("COFRE_SENHA_ERRADA", "Senha mestra incorreta.");
  return k;
}

async function abrirComCodigo(r: ChaveCofre, codigo: string): Promise<CryptoKey> {
  const k = await desembrulhar(r.porRecuperacao, await derivar(normalizarCodigo(codigo), deB64(r.salRecuperacao), r.iteracoes), true);
  if (!k) throw new ErroDeDominio("COFRE_CODIGO_ERRADO", "Código de recuperação incorreto.");
  return k;
}

/** Troca a senha mestra: só reembrulha a chave de dados (os segredos não mudam). */
export async function trocarSenha(r: ChaveCofre, atual: string, nova: string, agora: Date): Promise<ChaveCofre> {
  validarSenhaMestra(nova);
  const chave = await abrirComSenha(r, atual, true);
  const sal = aleatorio(16);
  return { ...r, salSenha: b64(sal), porSenha: await embrulhar(chave, await derivar(nova, sal, r.iteracoes)), atualizadoEm: agora.toISOString() };
}

/** Esqueceu a senha: com o código de recuperação define outra senha e ganha um código NOVO (o antigo deixa de valer). */
export async function recuperar(r: ChaveCofre, codigo: string, nova: string, agora: Date) {
  validarSenhaMestra(nova);
  const chave = await abrirComCodigo(r, codigo);
  const novoCodigo = novoCodigoRecuperacao();
  const [s1, s2] = [aleatorio(16), aleatorio(16)];
  const registro: ChaveCofre = {
    ...r,
    salSenha: b64(s1), porSenha: await embrulhar(chave, await derivar(nova, s1, r.iteracoes)),
    salRecuperacao: b64(s2), porRecuperacao: await embrulhar(chave, await derivar(normalizarCodigo(novoCodigo), s2, r.iteracoes)),
    atualizadoEm: agora.toISOString(),
  };
  return { registro, codigo: novoCodigo };
}

// ---------- segredos ----------
const associado = (organizacaoId: string, id: string) => texto.encode(`${organizacaoId}|${id}`);

export function validarConteudo(c: ConteudoSegredo) {
  exigir(textoPreenchido(c.rotulo), "SEGREDO_SEM_ROTULO", "Dê um nome ao acesso (ex.: Wi-Fi da loja).");
  exigir(textoPreenchido(c.senha) || textoPreenchido(c.usuario), "SEGREDO_VAZIO", "Informe ao menos o usuário ou a senha.");
}

export async function cifrarSegredo(chave: CryptoKey, ref: { organizacaoId: string; id: string }, c: ConteudoSegredo): Promise<Cifrado> {
  const iv = aleatorio(12);
  const dados = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: associado(ref.organizacaoId, ref.id) }, chave, texto.encode(JSON.stringify(c)));
  return { iv: b64(iv), dados: b64(dados) };
}

export async function decifrarSegredo(chave: CryptoKey, s: SegredoCifrado): Promise<ConteudoSegredo> {
  try {
    const claro = await subtle().decrypt({ name: "AES-GCM", iv: deB64(s.conteudo.iv), additionalData: associado(s.organizacaoId, s.id) }, chave, deB64(s.conteudo.dados));
    return JSON.parse(new TextDecoder().decode(claro)) as ConteudoSegredo;
  } catch {
    throw new ErroDeDominio("SEGREDO_ADULTERADO", "Este registro do cofre foi alterado ou não pertence a este cofre.");
  }
}
