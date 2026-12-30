import type { DirectoryProvenance } from '../../services/directory-client.js';

const registryCommits = 'https://github.com/gokite-ai/kite-x402-services/commit/';

/** Parses a recorded fetch time, ignoring malformed values instead of rendering Invalid Date. */
function parseFetchedAt(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function DirectoryProvenanceDetails({registry}: {registry: DirectoryProvenance}) {
  const {source, commit, fetchedAt, stale, error, errors} = registry;
  const fetchedDate = parseFetchedAt(fetchedAt);
  let snapshotStatus = source === 'official' ? 'Current' : 'Bundled';
  if (stale) snapshotStatus = 'Stale';
  if (source === 'official' && !commit) snapshotStatus = 'Unavailable';
  return (
    <details className="glass-card" style={{padding:'0.75rem 1rem', marginBottom:'1rem', overflowWrap:'anywhere'}}>
      <summary style={{cursor:'pointer'}}>
        Directory details{errors.length > 0
          ? ` · ${errors.length} invalid manifest${errors.length === 1 ? '' : 's'} excluded`
          : ''}
      </summary>
      <dl>
        <dt>Source</dt>
        <dd>{source === 'official' ? 'Official registry' : 'Bundled demo directory'}</dd>
        <dt>Source commit</dt>
        <dd>{commit ? <a href={registryCommits + commit}><code>{commit}</code></a> : 'Unavailable'}</dd>
        <dt>Last successful fetch</dt>
        <dd>{fetchedDate ? (
          <time dateTime={fetchedAt ?? undefined}>
            {fetchedDate.toLocaleString(undefined, {dateStyle:'medium', timeStyle:'long'})}
          </time>
        ) : 'Unavailable'}</dd>
        <dt>Snapshot status</dt>
        <dd>{snapshotStatus}</dd>
      </dl>
      {error && <p><strong>Refresh error</strong> {error}</p>}
      {errors.length > 0 && (
        <>
          <h3>Manifest validation errors</h3>
          <ul>{errors.map(({path, error}, index) => (
            <li key={index}><code>{path}</code> · {error}</li>
          ))}</ul>
        </>
      )}
    </details>
  );
}
