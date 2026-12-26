import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  interface CachedTeam {
    id: string;
    name: string;
    school: string;
    mascot: string;
    abbreviation: string;
    conference: string;
    color: string;
    alternateColor: string;
    logoUrl: string;
    record: string;
    wins: number;
    losses: number;
  }

  interface CachedAthlete {
    id: string;
    name: string;
    initials: string;
    jersey: string;
    position: string;
    classYear: string;
    heightDisplay: string;
    heightInches: number;
    weightDisplay: string;
    hometown: string;
    photoUrl: string;
    injuryStatus: string | null;
  }

  interface CachedRosterPayload {
    team: {
      id: string;
      displayName: string;
      location: string;
      name: string;
      abbreviation: string;
      color: string;
      logoUrl: string;
      recordSummary: string;
      seasonSummary: string;
      standingSummary: string;
    };
    coach: string | null;
    seasonLabel: string;
    athletes: CachedAthlete[];
  }

  let teamsCache: { data: CachedTeam[]; expiresAt: number } | null = null;
  const rosterCache = new Map<string, { data: CachedRosterPayload; expiresAt: number }>();

  const formatHeightApostrophe = (raw?: string, inches?: number): string => {
    if (typeof inches === 'number' && Number.isFinite(inches) && inches > 0) {
      const rounded = Math.round(inches);
      return `${Math.floor(rounded / 12)}'${rounded % 12}`;
    }
    if (!raw) return 'N/A';
    const match = raw.match(/(\d+)\s*'\s*(\d+)/);
    if (match) return `${match[1]}'${match[2]}`;
    return raw.replace(/["\u201d]/g, '').replace(/\s+/g, '');
  };

  const normalizeHex = (raw?: string, fallback = '1e293b'): string => {
    if (!raw) return `#${fallback}`;
    const cleaned = raw.replace(/^#/, '').trim();
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned}`;
    return `#${fallback}`;
  };

  const normalizeSeasonSlash = (raw?: string): string => {
    if (!raw) return '2026/27';
    return raw.replace(/[-–—]/g, '/');
  };

  app.get('/api/rosters/teams', async (_req, res) => {
    try {
      if (teamsCache && Date.now() < teamsCache.expiresAt) {
        res.json({ teams: teamsCache.data });
        return;
      }

      const [teamsRes, standingsRes] = await Promise.all([
        fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/teams?limit=400&groups=50'),
        fetch('https://site.api.espn.com/apis/v2/sports/basketball/mens-college-basketball/standings?level=2'),
      ]);

      if (!teamsRes.ok) {
        throw new Error(`Teams upstream returned ${teamsRes.status}`);
      }

      const teamsJson = (await teamsRes.json()) as {
        sports?: Array<{
          leagues?: Array<{
            teams?: Array<{
              team?: {
                id?: string;
                displayName?: string;
                location?: string;
                name?: string;
                abbreviation?: string;
                color?: string;
                alternateColor?: string;
                logos?: Array<{ href?: string }>;
              };
            }>;
          }>;
        }>;
      };

      const confMap = new Map<string, { conf: string; record: string; wins: number; losses: number }>();
      if (standingsRes.ok) {
        const standingsJson = (await standingsRes.json()) as {
          children?: Array<{
            shortName?: string;
            name?: string;
            standings?: {
              entries?: Array<{
                team?: { id?: string };
                stats?: Array<{ name?: string; type?: string; displayValue?: string; value?: number }>;
              }>;
            };
          }>;
        };

        for (const group of standingsJson.children ?? []) {
          const confName = (group.shortName || group.name || 'Independent').replace(/[-–—]/g, ' ');
          for (const entry of group.standings?.entries ?? []) {
            const id = entry.team?.id;
            if (!id) continue;
            const overall = entry.stats?.find((s) => s.name === 'overall')?.displayValue || '';
            const match = overall.match(/(\d+)\s*-\s*(\d+)/);
            const fallbackWins = entry.stats?.find((s) => s.name === 'wins')?.value;
            const fallbackLosses = entry.stats?.find((s) => s.name === 'losses')?.value;
            const wins = match ? Number.parseInt(match[1], 10) : typeof fallbackWins === 'number' ? fallbackWins : 0;
            const losses = match ? Number.parseInt(match[2], 10) : typeof fallbackLosses === 'number' ? fallbackLosses : 0;
            confMap.set(id, {
              conf: confName,
              record: `${wins}W ${losses}L`,
              wins,
              losses,
            });
          }
        }
      }

      const rawTeams = teamsJson.sports?.[0]?.leagues?.[0]?.teams ?? [];
      const teams: CachedTeam[] = rawTeams
        .map((item) => item.team)
        .filter((t): t is NonNullable<typeof t> => Boolean(t?.id && t?.displayName))
        .map((t) => {
          const id = String(t.id);
          const meta = confMap.get(id);
          const school = t.location || t.displayName || '';
          return {
            id,
            name: t.displayName || school,
            school,
            mascot: t.name || '',
            abbreviation: t.abbreviation || '',
            conference: meta?.conf || 'Division I',
            color: normalizeHex(t.color, '1e293b'),
            alternateColor: normalizeHex(t.alternateColor, '2563eb'),
            logoUrl: t.logos?.[0]?.href || `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`,
            record: meta ? `${meta.wins}W ${meta.losses}L` : '0W 0L',
            wins: meta?.wins ?? 0,
            losses: meta?.losses ?? 0,
          };
        })
        .sort((a, b) => a.school.localeCompare(b.school));

      teamsCache = {
        data: teams,
        expiresAt: Date.now() + 6 * 60 * 60 * 1000,
      };

      res.json({ teams });
    } catch (err) {
      console.error('Failed to fetch CBB teams:', err);
      res.status(502).json({ error: 'Unable to load Division I teams right now.' });
    }
  });

  app.get('/api/rosters/:teamId', async (req, res) => {
    const teamId = String(req.params.teamId || '').trim();
    if (!/^\d{1,6}$/.test(teamId)) {
      res.status(400).json({ error: 'Invalid team ID.' });
      return;
    }

    const cached = rosterCache.get(teamId);
    if (cached && Date.now() < cached.expiresAt) {
      res.json(cached.data);
      return;
    }

    try {
      const upstream = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/teams/${teamId}/roster?season=2027`
      );
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Team roster unavailable.' });
        return;
      }

      const data = (await upstream.json()) as {
        season?: { displayName?: string };
        coach?: Array<{ firstName?: string; lastName?: string }>;
        team?: {
          id?: string;
          displayName?: string;
          location?: string;
          name?: string;
          abbreviation?: string;
          color?: string;
          logo?: string;
          recordSummary?: string;
          seasonSummary?: string;
          standingSummary?: string;
        };
        athletes?: Array<{
          id?: string;
          fullName?: string;
          displayName?: string;
          jersey?: string;
          height?: number;
          displayHeight?: string;
          displayWeight?: string;
          position?: { abbreviation?: string; name?: string };
          experience?: { abbreviation?: string; displayValue?: string };
          birthPlace?: { displayText?: string; city?: string; state?: string; country?: string };
          headshot?: { href?: string };
          injuries?: Array<{ status?: string }>;
        }>;
      };

      const rawAthletes = data.athletes ?? [];
      const athletes: CachedAthlete[] = rawAthletes
        .filter((a) => a?.id && (a.fullName || a.displayName))
        .map((a) => {
          const name = (a.fullName || a.displayName || '').trim();
          const initials = name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('');
          const hometown =
            a.birthPlace?.displayText ||
            [a.birthPlace?.city, a.birthPlace?.state || a.birthPlace?.country].filter(Boolean).join(', ') ||
            'N/A';
          const injuryStatus = a.injuries?.[0]?.status || null;
          const weightClean = (a.displayWeight || '').replace(/\s*lbs?/i, ' lbs').trim() || 'N/A';
          const heightInches = typeof a.height === 'number' && Number.isFinite(a.height) ? Math.round(a.height) : 0;

          return {
            id: String(a.id),
            name,
            initials: initials || 'CB',
            jersey: a.jersey ? `#${a.jersey}` : 'N/A',
            position: a.position?.abbreviation || 'G',
            classYear: (a.experience?.abbreviation || 'FR').toUpperCase(),
            heightDisplay: formatHeightApostrophe(a.displayHeight, heightInches || undefined),
            heightInches,
            weightDisplay: weightClean,
            hometown,
            photoUrl: a.headshot?.href || '',
            injuryStatus,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      const coachEntry = data.coach?.[0];
      const coach =
        coachEntry && (coachEntry.firstName || coachEntry.lastName)
          ? [coachEntry.firstName, coachEntry.lastName].filter(Boolean).join(' ')
          : null;

      const recordMatch = (data.team?.recordSummary || '').match(/(\d+)\s*-\s*(\d+)/);
      const recordSummary = recordMatch
        ? `${recordMatch[1]}W ${recordMatch[2]}L`
        : data.team?.recordSummary
          ? data.team.recordSummary.replace(/[-–—]/g, ' ')
          : '0W 0L';
      const payload: CachedRosterPayload = {
        team: {
          id: String(data.team?.id || teamId),
          displayName: data.team?.displayName || 'College Team',
          location: data.team?.location || data.team?.displayName || 'College Team',
          name: data.team?.name || '',
          abbreviation: data.team?.abbreviation || '',
          color: normalizeHex(data.team?.color, '1e293b'),
          logoUrl: data.team?.logo || `https://a.espncdn.com/i/teamlogos/ncaa/500/${teamId}.png`,
          recordSummary,
          seasonSummary: normalizeSeasonSlash(data.team?.seasonSummary || data.season?.displayName),
          standingSummary: (data.team?.standingSummary || '').replace(/[-–—]/g, ' '),
        },
        coach,
        seasonLabel: normalizeSeasonSlash(data.season?.displayName),
        athletes,
      };

      rosterCache.set(teamId, {
        data: payload,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      res.json(payload);
    } catch (err) {
      console.error(`Failed to fetch roster for team ${teamId}:`, err);
      res.status(502).json({ error: 'Unable to load team roster right now.' });
    }
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`prospectguru server running at http://localhost:${PORT}`);
  });
}

createServer();
