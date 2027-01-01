/**
 * What the server does at once, whatever else it is busy with: some of it takes long and leaves the drafts alone, and some is not to wait for
 * what takes long. Everything else goes one after another there.
 */
export const AT_ONCE = new Set(['project-open', 'speech-text', 'git-look', 'git-news', 'send-log', 'ping', 'picture-keep', 'picture-from', 'font-keep'])
