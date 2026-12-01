#!/usr/bin/env node
/**
 * Vérificateur lexical : déclarations lexicales en double dans une même
 * portée (const/let/class/function). Tokeniseur prudent : commentaires,
 * chaînes, gabarits imbriqués, JSX (accolades équilibrées), types.
 * Les déclarations dans des listes entre parenthèses (for/catch/params)
 * sont isolées dans une portée temporaire pour éviter les faux positifs.
 *
 * Usage : node scripts/check-declarations.mjs <fichiers .ts/.tsx...>
 */
import { readFileSync } from "node:fs";

const files = process.argv.slice(2);
let issues = 0;

for (const file of files) {
  const src = readFileSync(file, "utf8");
  const n = src.length;
  let i = 0;
  let line = 1;
  // Pile de portées : chaque entrée = Map nom -> ligne de déclaration.
  const scopes = [new Map()];
  // Portées temporaires pour les listes entre parenthèses.
  const parenTemp = [];
  let parenDepth = 0;

  const push = () => scopes.push(new Map());
  const pop = () => scopes.pop();
  const declare = (name) => {
    const top = scopes[scopes.length - 1];
    if (top.has(name)) {
      console.log(`${file}:${line}: doublon "${name}" (première déclaration ligne ${top.get(name)})`);
      issues++;
    } else {
      top.set(name, line);
    }
  };

  const readString = (quote) => {
    while (i < n && src[i] !== quote) {
      if (src[i] === "\\") i++;
      else if (quote === "`" && src[i] === "$" && src[i + 1] === "{") {
        // Expression imbriquée dans un gabarit : analyse récursive équilibrée.
        i += 2;
        let depth = 0;
        while (i < n && !(depth === 0 && src[i] === "}")) {
          if (src[i] === '"' || src[i] === "'" || src[i] === "`") {
            const q = src[i];
            i++;
            while (i < n && src[i] !== q) {
              if (src[i] === "\\") i++;
              if (src[i] === "\n") line++;
              i++;
            }
          } else if (src[i] === "{") depth++;
          else if (src[i] === "}") depth--;
          else if (src[i] === "\n") line++;
          i++;
        }
        if (i < n) i++; // saute "}"
        continue;
      }
      if (src[i] === "\n") line++;
      i++;
    }
    i++; // guillemet fermant
  };

  const readLineComment = () => { while (i < n && src[i] !== "\n") i++; };
  const readBlockComment = () => {
    while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { if (src[i] === "\n") line++; i++; }
    i += 2;
  };

  /** Extrait les noms déclarés par une pattern de destructuration. */
  const patternNames = () => {
    const names = [];
    const open = src[i];
    const close = open === "{" ? "}" : "]";
    let depth = 0;
    let cur = "";
    let atValue = false; // après ":" dans un objet : alias ou valeur par défaut
    while (i < n) {
      const c = src[i];
      if (c === '"' || c === "'" || c === "`") { readString(c); continue; }
      if (c === "/" && src[i + 1] === "/") { readLineComment(); continue; }
      if (c === "/" && src[i + 1] === "*") { readBlockComment(); continue; }
      if (c === "{" || c === "[" || c === "(") { depth++; }
      else if (c === "}" || c === "]" || c === ")") { depth--; if (depth === 0) { i++; break; } }
      else if (c === ":" && depth === 1 && open === "{") { atValue = true; cur = ""; }
      else if (c === "," && depth === 1) {
        if (cur && !atValue) names.push(cur);
        cur = ""; atValue = false;
      } else if (/[A-Za-z0-9_$]/.test(c)) {
        cur += c;
      } else if (c === "\n") { line++; }
      i++;
    }
    if (cur && !atValue) names.push(cur);
    return names.filter((x) => !/^\d/.test(x));
  };

  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === " " || c === "\t" || c === "\r") { i++; continue; }
    if (c === "/" && src[i + 1] === "/") { readLineComment(); continue; }
    if (c === "/" && src[i + 1] === "*") { readBlockComment(); continue; }
    if (c === '"' || c === "'" || c === "`") { readString(c); continue; }
    if (c === "{") { push(); i++; continue; }
    if (c === "}") { if (scopes.length > 1) pop(); i++; continue; }
    if (c === "(") { parenDepth++; parenTemp.push(new Map()); i++; continue; }
    if (c === ")") { parenDepth--; parenTemp.pop(); i++; continue; }
    const m = /^(const|let|var|class|function|import|export)\b/.exec(src.slice(i, i + 10));
    if (m) {
      const kw = m[1];
      i += kw.length;
      if (kw === "export" || kw === "import") {
        if (kw === "import") {
          while (i < n && !/\bfrom\b/.test(src.slice(i, i + 6)) && src[i] !== "\n") {
            if (src[i] === "{") { patternNames(); } else i++;
          }
        }
        continue;
      }
      while (i < n && /\s/.test(src[i])) { if (src[i] === "\n") line++; i++; }
      if (src[i] === "{" || src[i] === "[") {
        for (const name of patternNames()) {
          if (parenDepth === 0) declare(name);
        }
      } else {
        const nm = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i));
        if (nm) {
          i += nm[0].length;
          if (parenDepth > 0) {
            // Déclaration dans une liste (for/catch/params) ou faussement
            // sous parenthèses (texte JSX) : contrôlée contre la portée
            // englobante sans y être enregistrée, ce qui évite les faux
            // positifs des boucles for successives tout en couvrant les
            // déclarations réelles.
            const top = scopes[scopes.length - 1];
            if (top.has(nm[0])) {
              console.log(`${file}:${line}: doublon "${nm[0]}" (première déclaration ligne ${top.get(nm[0])})`);
              issues++;
            }
          } else {
            declare(nm[0]);
          }
        }
      }
      continue;
    }
    i++;
  }
}

console.log(issues === 0 ? "Aucun doublon lexical détecté." : `${issues} doublon(s) détecté(s).`);
process.exit(issues === 0 ? 0 : 1);
