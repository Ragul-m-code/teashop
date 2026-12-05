import crypto from 'node:crypto';
import net from 'node:net';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'menu_admin';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

async function passwordMatches(password, stored) {
  if (typeof password !== 'string' || password.length > 200 || !stored) return false;
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return crypto.timingSafeEqual(hash, await scrypt(password, salt, 64));
}

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Use at least 8 characters for the password.';
  if (password.length > 200) return 'That password is too long.';
  return null;
}

// One home or phone connection owns a whole IPv6 /64, so every address in it counts as the same visitor.
export function visitorKey(ip = '') {
  if (!net.isIPv6(ip)) return ip;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split('%')[0].split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(':') : [];
    groups.push(...Array(Math.max(0, 8 - groups.length - rest.length)).fill('0'), ...rest);
  }
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

const readToken = (req) =>
  (req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);

export function createAuth(store) {
  const cookieOptions = (req) => ({ httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/' });

  async function startSession(req, res) {
    const token = crypto.randomBytes(32).toString('base64url');
    await store.addSession(sha256(token), Date.now() + SESSION_MS);
    res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
  }

  // Counts the try before the slow password check, so parallel guesses cannot slip past the limit.
  // The count is kept in the database because each server copy online has its own memory.
  async function allowTry(req, res) {
    if ((await store.countTry(visitorKey(req.ip), LOCK_MS)) <= MAX_FAILURES) return true;
    res.status(429).json({ error: 'Too many wrong tries. Wait 15 minutes and try again.' });
    return false;
  }
  const clearTries = (req) => store.clearTries(visitorKey(req.ip));

  async function isLoggedIn(req) {
    const token = readToken(req);
    return !!token && (await store.hasSession(sha256(token)));
  }

  const needsSetup = async () => !(await store.getSecret('password'));

  // Printed in the server window, or in Vercel's logs. Without it, whoever opened /admin first on a public address would own the menu.
  const setupCode = () => store.getOrCreateSecret('setupCode', crypto.randomBytes(9).toString('hex'));

  const alreadySet = (res) => res.status(409).json({ error: 'A password is already set. Reload the page and log in.' });

  return {
    isLoggedIn,
    needsSetup,
    setupCode,

    async requireLogin(req, res, next) {
      if (await isLoggedIn(req)) return next();
      res.status(401).json({ error: 'Please log in again.' });
    },

    async setup(req, res) {
      const { code, password } = req.body;
      if (!(await needsSetup())) return alreadySet(res);
      if (!(await allowTry(req, res))) return;
      if (typeof code !== 'string' || sha256(code.trim()) !== sha256(await setupCode())) {
        return res.status(403).json({ error: 'That setup code is not right. Copy it from the server window.' });
      }
      await clearTries(req);
      const problem = passwordProblem(password);
      if (problem) return res.status(400).json({ error: problem });
      const hash = await hashPassword(password);
      if (!(await needsSetup())) return alreadySet(res);
      await store.setSecret('password', hash);
      await store.deleteSecret('setupCode');
      await startSession(req, res);
      res.json({ ok: true });
    },

    async login(req, res) {
      if (!(await allowTry(req, res))) return;
      if (!(await passwordMatches(req.body.password, await store.getSecret('password')))) {
        return res.status(401).json({ error: 'Wrong password.' });
      }
      await clearTries(req);
      await startSession(req, res);
      res.json({ ok: true });
    },

    async logout(req, res) {
      const token = readToken(req);
      if (token) await store.deleteSession(sha256(token));
      res.clearCookie(COOKIE, cookieOptions(req));
      res.json({ ok: true });
    },

    async changePassword(req, res) {
      if (!(await allowTry(req, res))) return;
      if (!(await passwordMatches(req.body.current, await store.getSecret('password')))) {
        return res.status(400).json({ error: 'Your current password is wrong.' });
      }
      await clearTries(req);
      const problem = passwordProblem(req.body.password);
      if (problem) return res.status(400).json({ error: problem });
      await store.setSecret('password', await hashPassword(req.body.password));
      await store.deleteAllSessions();
      await startSession(req, res);
      res.json({ ok: true });
    },
  };
}
