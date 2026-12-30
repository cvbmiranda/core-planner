import type {
  DailyTrendItem,
  NewsArticleItem,
  NewsFeedResponse,
  NewsTopic,
} from '@core-planner/shared-types';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';

export const ALLOWED_NEWS_TOPICS: readonly NewsTopic[] = [
  'tecnologia',
  'financas',
  'saude',
  'ciencia',
  'esportes',
  'cultura',
  'mundo',
  'negocios',
] as const;

const DEFAULT_TOPICS: NewsTopic[] = ['tecnologia', 'financas', 'saude'];

const TOPIC_QUERIES: Record<NewsTopic, string> = {
  tecnologia: 'tecnologia inovação',
  financas: 'finanças economia mercado',
  saude: 'saúde bem-estar medicina',
  ciencia: 'ciência pesquisa',
  esportes: 'esportes futebol',
  cultura: 'cultura cinema livros',
  mundo: 'notícias internacionais mundo',
  negocios: 'negócios empresas startups',
};

const FALLBACK_ARTICLES: Record<NewsTopic, NewsArticleItem[]> = {
  tecnologia: [
    {
      title:
        'Resumo de Tecnologia: acompanhe novidades de software, IA e segurança digital',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=tecnologia&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'tecnologia',
    },
  ],
  financas: [
    {
      title: 'Resumo de Finanças: juros, inflação e planejamento pessoal em foco',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=financas&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'financas',
    },
  ],
  saude: [
    {
      title: 'Resumo de Saúde: hábitos preventivos, sono e nutrição equilibrada',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=saude&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'saude',
    },
  ],
  ciencia: [
    {
      title: 'Resumo de Ciência: descobertas recentes e pesquisa científica',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=ciencia&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'ciencia',
    },
  ],
  esportes: [
    {
      title: 'Resumo de Esportes: resultados da rodada e agenda esportiva',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=esportes&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'esportes',
    },
  ],
  cultura: [
    {
      title: 'Resumo de Cultura: estreias de cinema, música e lançamentos literários',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=cultura&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'cultura',
    },
  ],
  mundo: [
    {
      title: 'Resumo Internacional: principais acontecimentos globais do dia',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=mundo&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'mundo',
    },
  ],
  negocios: [
    {
      title: 'Resumo de Negócios: mercado corporativo, empreendedorismo e produtividade',
      source: 'Core Planner Digest',
      url: 'https://news.google.com/search?q=negocios&hl=pt-BR&gl=BR',
      published_at: new Date().toISOString(),
      topic: 'negocios',
    },
  ],
};

interface TopicCacheEntry {
  articles: NewsArticleItem[];
  sourceMode: 'live' | 'fallback';
  fetchedAt: number;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const topicCache = new Map<NewsTopic, TopicCacheEntry>();

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseRssItems(xml: string, topic: NewsTopic): NewsArticleItem[] {
  const items: NewsArticleItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < 4) {
    const block = match[1];
    const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(block);
    const linkMatch = /<link>([\s\S]*?)<\/link>/.exec(block);
    const pubMatch = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block);
    const sourceMatch = /<source[^>]*>([\s\S]*?)<\/source>/.exec(block);

    const rawTitle = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
    const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
    if (!rawTitle || !rawLink.startsWith('http')) continue;

    items.push({
      title: rawTitle.slice(0, 180),
      source: sourceMatch
        ? decodeXmlEntities(sourceMatch[1]).slice(0, 60)
        : 'Google News',
      url: rawLink,
      published_at: pubMatch
        ? new Date(decodeXmlEntities(pubMatch[1])).toISOString()
        : new Date().toISOString(),
      topic,
    });
  }

  return items;
}

async function fetchTopicArticles(topic: NewsTopic): Promise<TopicCacheEntry> {
  const cached = topicCache.get(topic);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  // Avoid external network flakiness during automated tests
  if (env.NODE_ENV === 'test') {
    const entry: TopicCacheEntry = {
      articles: FALLBACK_ARTICLES[topic],
      sourceMode: 'fallback',
      fetchedAt: Date.now(),
    };
    topicCache.set(topic, entry);
    return entry;
  }

  try {
    const q = encodeURIComponent(`${TOPIC_QUERIES[topic]} when:7d`);
    const url = `https://news.google.com/rss/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const parsed = parseRssItems(xml, topic);
    if (parsed.length > 0) {
      const entry: TopicCacheEntry = {
        articles: parsed,
        sourceMode: 'live',
        fetchedAt: Date.now(),
      };
      topicCache.set(topic, entry);
      return entry;
    }
  } catch {
    // Fall back safely
  }

  const fallbackEntry: TopicCacheEntry = {
    articles: FALLBACK_ARTICLES[topic],
    sourceMode: 'fallback',
    fetchedAt: Date.now(),
  };
  topicCache.set(topic, fallbackEntry);
  return fallbackEntry;
}

export async function getNewsTopicsForUser(userId: string): Promise<NewsTopic[]> {
  const result = await pool.query<{ topics: NewsTopic[] }>(
    `SELECT topics FROM news_preferences WHERE user_id = $1`,
    [userId]
  );
  if (!result.rows[0] || !Array.isArray(result.rows[0].topics)) {
    return [...DEFAULT_TOPICS];
  }
  const filtered = result.rows[0].topics.filter((t): t is NewsTopic =>
    ALLOWED_NEWS_TOPICS.includes(t)
  );
  return filtered.length > 0 ? filtered : [...DEFAULT_TOPICS];
}

export async function saveNewsTopicsForUser(
  userId: string,
  topics: NewsTopic[]
): Promise<NewsTopic[]> {
  const unique = Array.from(new Set(topics));
  const result = await pool.query<{ topics: NewsTopic[] }>(
    `INSERT INTO news_preferences (user_id, topics)
     VALUES ($1, $2::text[])
     ON CONFLICT (user_id)
     DO UPDATE SET topics = EXCLUDED.topics, updated_at = NOW()
     RETURNING topics`,
    [userId, unique]
  );
  return result.rows[0].topics;
}

export async function getNewsFeedForUser(userId: string): Promise<NewsFeedResponse> {
  const topics = await getNewsTopicsForUser(userId);
  const results = await Promise.all(topics.map((topic) => fetchTopicArticles(topic)));

  const articles = results
    .flatMap((r) => r.articles)
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .slice(0, 12);
  const anyLive = results.some((r) => r.sourceMode === 'live');
  const trends: DailyTrendItem[] = topics.slice(0, 4).map((topic, idx) => {
    const first = results[idx]?.articles[0];
    return {
      title: first ? first.title : `Tendências em ${topic}`,
      topic,
      summary: first ? `Fonte: ${first.source}` : `Tópico em destaque para ${topic}.`,
    };
  });

  return {
    topics,
    articles,
    trends,
    source_mode: anyLive ? 'live' : 'fallback',
    cached_at: new Date().toISOString(),
  };
}
