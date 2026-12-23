// Pencarian project sederhana di sisi client: semua kata di query harus muncul di teks project.

export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function matchesQuery(searchText: string, query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return words.every((w) => searchText.includes(w));
}
