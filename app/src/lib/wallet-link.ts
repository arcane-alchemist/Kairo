export function metaMaskLink(raw: string) {
  const url = new URL(raw);
  const scheme = url.protocol === 'metamask:' && url.hostname === 'connect' && url.pathname === '/mwp';
  const universal =
    url.protocol === 'https:' && url.hostname === 'metamask.app.link' && url.pathname === '/connect/mwp';
  if ((!scheme && !universal) || url.username || url.password || url.port || url.hash)
    throw Error('Unexpected wallet link.');
  const payload = url.searchParams.get('p');
  const id = url.searchParams.get('id');
  if (!!payload === !!id) throw Error('Expected a connection request or an existing session.');
  return 'metamask://connect/mwp' + url.search;
}
