import { call, sessionId } from './ubus.svelte';

const PATH = '/tmp/backup.tar.gz';
type Exec = { code: number; stdout?: string; stderr?: string };

/** Uploads the archive through cgi-io (the endpoint LuCI uses) to a RAM file. */
export async function uploadBackup(file: File) {
	const form = new FormData();
	form.set('sessionid', sessionId() ?? '');
	form.set('filename', PATH);
	form.set('filemode', '0600');
	form.set('filedata', file);
	const res = await fetch('/cgi-bin/cgi-upload', { method: 'POST', body: form });
	if (!res.ok) throw new Error(`Upload failed (HTTP ${res.status})`);
}

/** A backup holds files under etc/ only; anything else (or a path climbing out with ..) is refused. */
export const safeMember = (p: string) => /^(\.\/)?etc\//.test(p) && !p.split('/').includes('..');

/** Lists the uploaded archive and refuses one that is not a plain router config backup. */
export async function checkBackup(): Promise<string | null> {
	const r = await call<Exec>('file', 'exec', { command: '/bin/tar', params: ['-tzf', PATH] });
	if (r.code !== 0) return 'This is not a valid backup archive.';
	const names = (r.stdout ?? '').split('\n').filter(Boolean);
	if (!names.some((n) => /^(\.\/)?etc\/config\//.test(n)))
		return 'No router settings found in this archive.';
	const bad = names.find((n) => !n.endsWith('/') && !safeMember(n));
	return bad ? `The archive holds a file outside /etc (${bad}).` : null;
}

/** Restores the uploaded archive. The caller reboots afterwards. */
export async function restoreBackup() {
	const r = await call<Exec>('file', 'exec', {
		command: '/sbin/sysupgrade',
		params: ['--restore-backup', PATH]
	});
	if (r.code !== 0) throw new Error((r.stderr || r.stdout || 'Restore failed').trim());
}
