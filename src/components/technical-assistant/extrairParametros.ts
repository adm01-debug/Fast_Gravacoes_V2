/**
 * Extrai pares "Nome: valor" citados na resposta tecnica (ex: "Velocidade
 * sugerida: 800 mm/s", "Temperatura **210 °C**"). É heurística de leitura:
 * não inventa parâmetro que não esteja escrito na própria resposta.
 */
export function extrairParametros(texto: string): Array<{ nome: string; valor: string }> {
  const achados: Array<{ nome: string; valor: string }> = [];
  const vistos = new Set<string>();
  // \u00b0 fica em String.raw porque o parser nao aceita o caractere solto na regex.
  const re = new RegExp(String.raw`^[\s>*\-\d.*_]*([A-Za-z\u00c0-\u017f][A-Za-z\u00c0-\u017f0-9 /-]{2,30}?)\s*(?::|=)\s*\**\s*([\d.,]+\s*(?:mm/s|mm|cm|m/s|s|ms|min|h|rpm|\u00b0C|%|bar|MPa|N|g|kg|ml|L))\b`, 'gim');
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) {
    const nome = m[1].replace(/^\**|\**$/g, '').trim();
    const chave = nome.toLowerCase();
    if (!nome || vistos.has(chave)) continue;
    vistos.add(chave);
    achados.push({ nome, valor: m[2].replace(/\s+/g, ' ').trim() });
  }
  return achados;
}
