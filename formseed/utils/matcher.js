/**
 * FormSeed — Matcher module
 * Handles domain glob matching, page pattern matching,
 * and template resolution for the current URL.
 */
const FormSeedMatcher = (() => {
  /**
   * Match a domain against a glob pattern.
   * Supports '*' as wildcard for subdomains.
   * e.g. "*.myshop.com" matches "staging.myshop.com"
   */
  function matchDomain(domain, pattern) {
    if (!domain || !pattern) return false;
    domain = domain.toLowerCase();
    pattern = pattern.toLowerCase();
    if (domain === pattern) return true;
    const regex = globToRegex(pattern);
    return regex.test(domain);
  }

  /**
   * Convert a glob pattern to a RegExp.
   * '*' matches any characters except dots (single segment).
   * '**' matches any characters including dots (multiple segments).
   */
  function globToRegex(glob) {
    let regexStr = '^';
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      if (c === '*') {
        if (glob[i + 1] === '*') {
          regexStr += '.*';
          i++;
        } else {
          regexStr += '[^.]*';
        }
      } else if (c === '?') {
        regexStr += '[^.]';
      } else if ('.+^${}()|[]\\'.includes(c)) {
        regexStr += '\\' + c;
      } else {
        regexStr += c;
      }
    }
    regexStr += '$';
    return new RegExp(regexStr);
  }

  /**
   * Match a URL path against a page pattern (regex or glob).
   */
  function matchPage(urlPath, pagePattern) {
    if (!pagePattern) return true;
    try {
      const regex = new RegExp(pagePattern);
      return regex.test(urlPath);
    } catch {
      return urlPath.includes(pagePattern);
    }
  }

  /**
   * Given a full URL, environments, and templates,
   * return an array of matching templates sorted by specificity.
   */
  function getMatchingTemplates(url, environments, templates) {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return [];
    }

    const domain = parsedUrl.hostname;
    const path = parsedUrl.pathname + parsedUrl.search;

    // Find matching environment IDs
    const matchingEnvIds = new Set();
    for (const env of environments) {
      if (matchDomain(domain, env.domainPattern)) {
        matchingEnvIds.add(env.id);
      }
    }

    if (matchingEnvIds.size === 0) return [];

    // Find templates that match both env and page pattern
    const matched = [];
    for (const tpl of templates) {
      const hasMatchingEnv = tpl.envIds.some(eid => matchingEnvIds.has(eid));
      if (!hasMatchingEnv) continue;
      if (!matchPage(path, tpl.pagePattern)) continue;
      matched.push(tpl);
    }

    // Sort: more specific pagePattern first (longer pattern = more specific)
    matched.sort((a, b) => (b.pagePattern || '').length - (a.pagePattern || '').length);

    return matched;
  }

  /**
   * Find the matching environment for a domain.
   */
  function getMatchingEnvironment(domain, environments) {
    for (const env of environments) {
      if (matchDomain(domain, env.domainPattern)) {
        return env;
      }
    }
    return null;
  }

  // Expose
  if (typeof window !== 'undefined') {
    window.FormSeedMatcher = {
      matchDomain,
      matchPage,
      getMatchingTemplates,
      getMatchingEnvironment,
      globToRegex
    };
  }

  return {
    matchDomain,
    matchPage,
    getMatchingTemplates,
    getMatchingEnvironment,
    globToRegex
  };
})();
