import { mkdir, writeFile } from "node:fs/promises";

const username = "Engineer-husnain";
const apiBase = "https://api.github.com";
const token = process.env.GITHUB_TOKEN;

if (!token) {
  throw new Error("GITHUB_TOKEN is required to fetch profile data.");
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed (${response.status}): ${url}`);
  }

  return response.json();
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function cardStart(title, height) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="${height}" viewBox="0 0 495 ${height}" role="img" aria-label="${escapeXml(title)}">
  <rect x="1" y="1" width="493" height="${height - 2}" rx="10" fill="#0d1117" stroke="#00d4aa" stroke-width="2"/>
  <text x="24" y="34" fill="#00d4aa" font-family="Arial, sans-serif" font-size="18" font-weight="700">${escapeXml(title)}</text>`;
}

function makeStatsCard(stats) {
  const metrics = [
    ["Public repositories", stats.repositories],
    ["Stars", stats.stars],
    ["Forks", stats.forks],
    ["Followers", stats.followers],
  ];

  const rows = metrics.map(([label, value], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = 26 + column * 235;
    const y = 80 + row * 62;
    return `<text x="${x}" y="${y}" fill="#c9d1d9" font-family="Arial, sans-serif" font-size="13">${label}</text>
  <text x="${x}" y="${y + 27}" fill="#00d4aa" font-family="Arial, sans-serif" font-size="22" font-weight="700">${value}</text>`;
  }).join("\n  ");

  return `${cardStart("GitHub Public Stats", 180)}
  ${rows}
</svg>
`;
}

function makeLanguagesCard(languages) {
  const allEntries = Object.entries(languages).sort((left, right) => right[1] - left[1]);
  const total = allEntries.reduce((sum, [, bytes]) => sum + bytes, 0);
  const entries = allEntries.length > 6
    ? [
      ...allEntries.slice(0, 5),
      ["Other", allEntries.slice(5).reduce((sum, [, bytes]) => sum + bytes, 0)],
    ]
    : allEntries;
  const colors = ["#00d4aa", "#00b4d8", "#0077b6", "#7c83fd", "#f2cc60", "#f78166"];
  let cumulativeBytes = 0;
  const barY = 62;
  const barWidth = 447;

  const bars = entries.map(([, bytes], index) => {
    const startX = 24 + Math.round((cumulativeBytes / total) * barWidth);
    cumulativeBytes += bytes;
    const endX = 24 + Math.round((cumulativeBytes / total) * barWidth);
    const bar = `<rect x="${startX}" y="${barY}" width="${endX - startX}" height="10" fill="${colors[index]}"/>`;
    return bar;
  }).join("\n  ");

  const rows = entries.map(([name, bytes], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const labelX = 26 + column * 235;
    const labelY = 98 + row * 26;
    const percent = total ? Math.round((bytes / total) * 100) : 0;
    return `<circle cx="${labelX + 5}" cy="${labelY - 4}" r="5" fill="${colors[index]}"/>
  <text x="${labelX + 16}" y="${labelY}" fill="#c9d1d9" font-family="Arial, sans-serif" font-size="13">${escapeXml(name)}</text>
  <text x="${labelX + 205}" y="${labelY}" text-anchor="end" fill="#8b949e" font-family="Arial, sans-serif" font-size="12">${percent}%</text>`;
  }).join("\n  ");

  return `${cardStart("Top Languages (Public Repositories)", 180)}
  ${bars || `<text x="24" y="78" fill="#c9d1d9" font-family="Arial, sans-serif" font-size="13">No language data available</text>`}
  ${rows}
</svg>
`;
}

const profile = await fetchJson(`${apiBase}/users/${username}`);
const repositories = [];
for (let page = 1; ; page += 1) {
  const batch = await fetchJson(
    `${apiBase}/users/${username}/repos?type=owner&per_page=100&page=${page}`,
  );
  repositories.push(...batch);
  if (batch.length < 100) break;
}

const originalRepositories = repositories.filter((repo) => !repo.fork);
const languageMaps = await Promise.all(
  originalRepositories.map((repo) => fetchJson(repo.languages_url)),
);
const languages = {};
for (const languageMap of languageMaps) {
  for (const [language, bytes] of Object.entries(languageMap)) {
    languages[language] = (languages[language] ?? 0) + bytes;
  }
}

const stats = {
  repositories: originalRepositories.length,
  stars: originalRepositories.reduce((sum, repo) => sum + repo.stargazers_count, 0),
  forks: originalRepositories.reduce((sum, repo) => sum + repo.forks_count, 0),
  followers: profile.followers,
};

await mkdir("assets", { recursive: true });
await Promise.all([
  writeFile("assets/github-stats.svg", makeStatsCard(stats)),
  writeFile("assets/top-languages.svg", makeLanguagesCard(languages)),
]);
