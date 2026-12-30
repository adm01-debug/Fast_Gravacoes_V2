// Casa o IP com uma entrada de allowlist / blocklist que pode ser IP solto ou
// rede em notacao CIDR.
//
// Antes esta regra vivia duplicada em check-login-lockout e validate-login-ip,
// e nos dois lugares ela comparava TEXTO quando a entrada era um IP solto:
// `ip === cidr`. A coluna do painel e inet, entao um bloqueio em
// '200.1.2.0/24' nunca fechava a rede (a comparacao caia no caminho de rede,
// mas o cadastro de IP solto do mesmo jeito), e um IP canonico do banco
// ('1.2.3.4') nao casava com o que o cabecalho entregava ('1.2.3.04'), nem
// com IPv6 comprimido de forma diferente. Aqui a comparacao e feita sobre o
// endereco normalizado.

export function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return ((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0;
}

/** IPv6 em forma canonica (RFC 5952), ou null se nao for IPv6. */
export function canonIpa(ip: string): string | null {
  const bruto = ip.trim().toLowerCase();
  const semZona = bruto.split("%")[0];
  if (!semZona.includes(":")) return null;

  // IPv4 embutido no fim (::ffff:1.2.3.4) vira dois grupos hexa.
  let texto = semZona;
  if (texto.includes(".")) {
    const ultimo = texto.slice(texto.lastIndexOf(":") + 1);
    const v4 = ipv4ToInt(ultimo);
    if (v4 === null) return null;
    texto = texto.slice(0, texto.length - ultimo.length) +
      `${(v4 >>> 16).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }

  const partes = texto.split("::");
  if (partes.length > 2) return null;
  const inicio = partes[0] ? partes[0].split(":") : [];
  // "1::" termina com separador: o pedaco vazio no fim nao e grupo.
  const sufixo = partes.length === 2 && partes[1] ? partes[1] : "";
  const fim = sufixo ? sufixo.split(":") : [];
  const faltando = 8 - inicio.length - fim.length;
  if (partes.length === 1 && faltando !== 0) return null;
  if (faltando < 0) return null;
  const grupos = [...inicio, ...Array(Math.max(faltando, 0)).fill("0"), ...fim];
  if (grupos.length !== 8) return null;
  const hexa: string[] = [];
  for (const g of grupos) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    hexa.push(parseInt(g, 16).toString(16));
  }
  return hexa.join(":");
}

/** Compara dois enderecos ja normalizados. IPv4 e IPv6 nunca se misturam. */
export function mesmoEndereco(a: string, b: string): boolean {
  const a4 = ipv4ToInt(a);
  const b4 = ipv4ToInt(b);
  if (a4 !== null || b4 !== null) return a4 !== null && b4 !== null && a4 === b4;
  const a6 = canonIpa(a);
  const b6 = canonIpa(b);
  if (a6 === null || b6 === null) return false;
  return a6 === b6;
}

export function ipMatchesCidr(ip: string, cidr: string): boolean {
  const alvo = (ip ?? "").trim();
  const entrada = (cidr ?? "").trim();
  if (!alvo || !entrada) return false;
  if (!entrada.includes("/")) return mesmoEndereco(alvo, entrada);

  const [rede, bitsStr] = entrada.split("/");
  const bits = parseInt(bitsStr, 10);

  const ipInt = ipv4ToInt(alvo);
  const redeInt = ipv4ToInt(rede);
  if (ipInt !== null || redeInt !== null) {
    // Rede IPv4 com endereco IPv6 nao casa; IPv4-mapped e resolvido antes.
    if (ipInt === null || redeInt === null) return false;
    if (Number.isNaN(bits) || bits < 0 || bits > 32) return false;
    if (bits === 0) return true;
    const mask = (0xffffffff << (32 - bits)) >>> 0;
    return (ipInt & mask) === (redeInt & mask);
  }

  // IPv6: compara os 8 grupos hexadecimal de 16 bits.
  const ipG = canonIpa(alvo);
  const redeG = canonIpa(rede);
  if (ipG === null || redeG === null) return false;
  if (Number.isNaN(bits) || bits < 0 || bits > 128) return false;
  const a = ipG.split(":").map((g) => parseInt(g, 16));
  const b = redeG.split(":").map((g) => parseInt(g, 16));
  let restantes = bits;
  for (let i = 0; i < 8 && restantes > 0; i++) {
    const usados = Math.min(16, restantes);
    const mask = usados === 16 ? 0xffff : (0xffff << (16 - usados)) & 0xffff;
    if ((a[i] & mask) !== (b[i] & mask)) return false;
    restantes -= usados;
  }
  return true;
}
