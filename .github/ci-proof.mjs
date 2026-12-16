// CI records only metadata from PRs. Never download or execute PR artifacts on main.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 60000 }).trim();
const { GITHUB_REPOSITORY: repo, GITHUB_REF: ref, GITHUB_EVENT_NAME: event, GITHUB_SHA: sha } = process.env;
const output = (key, value) => appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n');
const workflow = 'ci.yml';
const tree = run('git', 'rev-parse', 'HEAD^{tree}');
const runtime = [process.version, run('npm', '--version'), process.platform, process.arch].join('-');
const prefix = (source, attempt) => ['checked-v1', source, attempt, tree, runtime].join('-') + '-';
const api = route => JSON.parse(run('gh', 'api', 'repos/' + repo + '/actions/' + route));
if (run('git', 'rev-parse', 'HEAD') !== sha) throw Error('Unexpected checkout');

function previous(source, commit) {
  if (!commit) return;
  try {
    const path = 'workflows/' + workflow + '/runs?event=' + source + '&head_sha=' + commit + '&per_page=10';
    const job = api(path).workflow_runs.find(r => source !== 'push' || r.head_branch === 'main');
    if (job?.status !== 'completed' || job.conclusion !== 'success' || job.event !== source ||
        job.repository.full_name !== repo || job.head_repository?.full_name !== repo ||
        job.path !== '.github/workflows/' + workflow || job.head_sha !== commit) return;
    const start = prefix(source, job.run_attempt);
    const names = api('runs/' + job.id + '/artifacts').artifacts.filter(a => a.expired === false).map(a => a.name);
    const matches = names.filter(n => n.startsWith(start) && /^pass$/.test(n.slice(start.length)));
    if (matches.length === 1) return { id: job.id, digest: matches[0].slice(start.length), names };
  } catch {
    console.log('No usable verification evidence. Running all checks.');
  }
}

const mode = process.argv[2];
if (mode === 'record') {
  output('name', prefix(event, process.env.GITHUB_RUN_ATTEMPT) + 'pass');
} else if (mode === 'merge' && event === 'push' && ref === 'refs/heads/main') {
  const parents = run('git', 'show', '-s', '--format=%P', 'HEAD').split(' ');
  const proof = parents.length === 2 && previous('pull_request', parents[1]);
  if (proof) {
    console.log('Matched the tested merge tree in PR run ' + proof.id);
    output('match', proof.digest);
  }
} else throw Error('Unexpected event or verification mode');
