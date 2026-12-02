const commitsApiUrl = 'https://api.github.com/repos/LIGHT201/goremachine/commits';
const commitsPerPage = 100;

async function fetchAllCommits() {
    const commits = [];
    let page = 1;

    while (true) {
        const url = new URL(commitsApiUrl);
        url.searchParams.set('per_page', commitsPerPage);
        url.searchParams.set('page', page);

        const response = await fetch(url, {
            headers: { Accept: 'application/vnd.github+json' }
        });

        if (!response.ok) {
            let detail = '';
            try {
                const error = await response.json();
                detail = error.message ? `: ${error.message}` : '';
            } catch {
                // Use the HTTP status when the response has no readable JSON body.
            }
            throw new Error(`GitHub returned ${response.status}${detail}`);
        }

        const pageCommits = await response.json();
        if (!Array.isArray(pageCommits)) {
            throw new Error('GitHub returned an unexpected commit list.');
        }

        commits.push(...pageCommits);
        if (pageCommits.length < commitsPerPage) {
            return commits;
        }
        page += 1;
    }
}

function separateCoAuthors(commitMessage) {
    const lines = commitMessage.split(/\r?\n/);
    let trailerEnd = lines.length;
    while (trailerEnd > 0 && !lines[trailerEnd - 1].trim()) {
        trailerEnd -= 1;
    }

    let trailerStart = trailerEnd;
    while (
        trailerStart > 0
        && /^[A-Za-z0-9-]+:\s*\S/.test(lines[trailerStart - 1])
    ) {
        trailerStart -= 1;
    }

    const trailerLines = lines.slice(trailerStart, trailerEnd);
    const coAuthors = trailerLines
        .filter((line) => /^Co-authored-by:/i.test(line))
        .map((line) => line
            .replace(/^Co-authored-by:\s*/i, '')
            .replace(/\s*<[^<>]*>\s*$/, '')
            .trim())
        .filter(Boolean);

    if (coAuthors.length === 0) {
        return { message: commitMessage, coAuthors };
    }

    const cleanLines = [
        ...lines.slice(0, trailerStart),
        ...trailerLines.filter((line) => !/^Co-authored-by:/i.test(line)),
        ...lines.slice(trailerEnd)
    ];

    return { message: cleanLines.join('\n').trimEnd(), coAuthors };
}

function renderCommits(commits, list) {
    const sortedCommits = commits.sort((first, second) => {
        const firstDate = Date.parse(
            first.commit.committer?.date || first.commit.author?.date || ''
        ) || 0;
        const secondDate = Date.parse(
            second.commit.committer?.date || second.commit.author?.date || ''
        ) || 0;
        return secondDate - firstDate;
    });

    const fragment = document.createDocumentFragment();
    for (const commit of sortedCommits) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        const author = document.createElement('span');
        const coAuthors = document.createElement('span');
        const message = document.createElement('span');
        const date = document.createElement('time');
        const commitDate = commit.commit.committer?.date
            || commit.commit.author?.date
            || '';
        const parsedMessage = separateCoAuthors(commit.commit.message);

        link.className = 'commit-link';
        link.href = commit.html_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        author.className = 'commit-author';
        author.textContent = commit.author?.login
            ? `@${commit.author.login}`
            : commit.commit.author?.name || 'Unknown author';

        coAuthors.className = 'commit-coauthors';
        coAuthors.textContent = `Co-authored by ${parsedMessage.coAuthors.join(', ')}`;

        message.className = 'commit-message';
        message.textContent = parsedMessage.message;

        date.className = 'commit-date';
        if (commitDate) {
            date.dateTime = commitDate;
            date.textContent = new Date(commitDate).toLocaleString();
        }

        link.append(author);
        if (parsedMessage.coAuthors.length > 0) {
            link.append(coAuthors);
        }
        link.append(date, message);
        item.append(link);
        fragment.append(item);
    }

    list.replaceChildren(fragment);
}

document.addEventListener('DOMContentLoaded', async () => {
    const status = document.getElementById('commit-status');
    const list = document.getElementById('commit-list');
    if (!status || !list) {
        return;
    }

    try {
        const commits = await fetchAllCommits();
        renderCommits(commits, list);
        status.textContent = `${commits.length} ${commits.length === 1 ? 'commit' : 'commits'}`;
    } catch (error) {
        console.error('Unable to load repository commits.', error);
        status.textContent = `Unable to load commits: ${error.message}`;
    }
});
