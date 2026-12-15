import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, "config.json");
const outDir = path.join(__dirname, "data");
const outPath = path.join(outDir, "github.json");

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log("No GITHUB_TOKEN found — skipping GitHub API fetch (cards will render with sample data).");
  process.exit(0);
}

const config = JSON.parse(await fs.readFile(configPath, "utf8"));
const username = config.username;

const query = `
query($login: String!) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "kuttykishorekk-profile-cards",
  },
  body: JSON.stringify({ query, variables: { login: username } }),
});

if (!res.ok) {
  const text = await res.text();
  throw new Error(`GitHub GraphQL error ${res.status}: ${text}`);
}

const json = await res.json();
if (json.errors?.length) {
  throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
}

const user = json.data?.user;
if (!user) {
  throw new Error(`GitHub user "${username}" not found.`);
}

const cc = user.contributionsCollection;
const repoNodes = user.repositories.nodes ?? [];
const stars = repoNodes.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

const langMap = new Map();
for (const repo of repoNodes) {
  for (const edge of repo.languages?.edges ?? []) {
    const name = edge.node.name;
    const prev = langMap.get(name) ?? { name, color: edge.node.color || "#888888", size: 0 };
    prev.size += edge.size;
    langMap.set(name, prev);
  }
}
const languages = [...langMap.values()]
  .sort((a, b) => b.size - a.size)
  .slice(0, 8);

const days = (cc.contributionCalendar?.weeks ?? [])
  .flatMap((w) => w.contributionDays ?? [])
  .sort((a, b) => a.date.localeCompare(b.date));

const levelMap = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const normalizedDays = days.map((d) => ({
  date: d.date,
  count: d.contributionCount,
  level: levelMap[d.contributionLevel] ?? (d.contributionCount > 0 ? 1 : 0),
}));

const data = {
  fetchedAt: new Date().toISOString(),
  isSample: false,
  stats: {
    commits: (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0),
    prs: cc.totalPullRequestContributions || 0,
    issues: cc.totalIssueContributions || 0,
    stars,
    repos: user.repositories.totalCount || 0,
    followers: user.followers?.totalCount || 0,
  },
  languages,
  calendar: {
    total: cc.contributionCalendar?.totalContributions || 0,
    days: normalizedDays,
  },
};

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(outPath, JSON.stringify(data, null, 2));
console.log(`Saved GitHub data for ${username} to ${outPath}`);
