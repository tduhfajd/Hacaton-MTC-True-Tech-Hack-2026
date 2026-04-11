export type DiffPart = { text: string; type: "same" | "add" | "remove" };

export function diffWords(oldText: string, newText: string): DiffPart[] {
  const oldWords = oldText.split(/(\s+)/);
  const newWords = newText.split(/(\s+)/);
  const result: DiffPart[] = [];

  const m = oldWords.length;
  const n = newWords.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldWords[i - 1] === newWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  let i = m, j = n;
  const parts: DiffPart[] = [];
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldWords[i - 1] === newWords[j - 1]) {
      parts.push({ text: oldWords[i - 1], type: "same" });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      parts.push({ text: newWords[j - 1], type: "add" });
      j--;
    } else {
      parts.push({ text: oldWords[i - 1], type: "remove" });
      i--;
    }
  }

  parts.reverse();

  let current: DiffPart | null = null;
  for (const p of parts) {
    if (current && current.type === p.type) {
      current.text += p.text;
    } else {
      if (current) result.push(current);
      current = { ...p };
    }
  }
  if (current) result.push(current);

  return result;
}
