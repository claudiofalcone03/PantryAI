/**
 * Estrae in modo ultra-robusto blocchi JSON da risposte LLM,
 * gestendo trailing commas, markdown, preamboli, postscript e parentesi dentro stringhe quotate.
 */
export function extractJsonFromResponse<T = any>(text: string): T {
  if (!text || typeof text !== "string") {
    throw new Error("Testo di risposta non valido o vuoto.");
  }

  const trimmed = text.trim();

  const tryParse = (str: string): T | null => {
    try {
      return JSON.parse(str) as T;
    } catch {
      try {
        // Rimuove virgole finali frequenti nelle risposte degli LLM (, } o , ])
        const sanitized = str.replace(/,\s*([}\]])/g, "$1");
        return JSON.parse(sanitized) as T;
      } catch {
        return null;
      }
    }
  };

  // 1. Parsing diretto del testo integrale
  const direct = tryParse(trimmed);
  if (direct !== null) return direct;

  // 2. Estrazione da blocchi di codice markdown ```json ... ``` o ``` ... ```
  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  let match: RegExpExecArray | null;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    const blockContent = match[1]?.trim();
    if (blockContent) {
      const parsed = tryParse(blockContent);
      if (parsed !== null) return parsed;
    }
  }

  // 3. Raccolta candidati esterni più ampi {...} e [...]
  const candidates: string[] = [];
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(text.substring(firstBrace, lastBrace + 1));
  }

  const firstBracket = text.indexOf("[");
  const lastBracket = text.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(text.substring(firstBracket, lastBracket + 1));
  }

  if (firstBrace !== -1 && firstBracket !== -1 && firstBracket < firstBrace && lastBracket >= lastBrace) {
    candidates.reverse();
  }

  const parsedCandidates: T[] = [];
  for (const cand of candidates) {
    const parsed = tryParse(cand);
    if (parsed !== null) parsedCandidates.push(parsed);
  }

  if (parsedCandidates.length > 0) {
    const rich = parsedCandidates.find(
      (c) => typeof c === "object" && c !== null && Object.keys(c as object).length > 0
    );
    return rich !== undefined ? rich : parsedCandidates[0]!;
  }

  // 4. Scansione iterativa bilanciata STRING-AWARE (ignora { } [ ] dentro stringhe JSON quotate, rispettando \" e \\)
  const searchBalanced = (
    openChar: "{" | "[",
    closeChar: "}" | "]"
  ): { value: T; start: number } | null => {
    for (let start = 0; start < text.length; start++) {
      if (text[start] !== openChar) continue;

      let depth = 0;
      let inString = false;
      let escaped = false;

      for (let i = start; i < text.length; i++) {
        const char = text[i]!;

        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (char === "\\") {
            escaped = true;
          } else if (char === '"') {
            inString = false;
          }
          continue;
        }

        if (char === '"' && depth > 0) {
          inString = true;
          continue;
        }

        if (char === openChar) {
          depth++;
        } else if (char === closeChar && depth > 0) {
          depth--;
          if (depth === 0) {
            const segment = text.substring(start, i + 1);
            const parsed = tryParse(segment);
            if (parsed !== null) return { value: parsed, start };
            break;
          }
        }
      }
    }
    return null;
  };

  const balancedArray = searchBalanced("[", "]");
  const balancedObj = searchBalanced("{", "}");
  const validArray =
    balancedArray !== null && (!Array.isArray(balancedArray.value) || balancedArray.value.length > 0)
      ? balancedArray
      : null;

  if (validArray && balancedObj) {
    return validArray.start < balancedObj.start ? validArray.value : balancedObj.value;
  }
  if (validArray) return validArray.value;
  if (balancedObj) return balancedObj.value;

  throw new Error("Nessun frammento JSON valido individuato nella risposta del modello.");
}
