const storefrontHosts = new Set(['saqinahouse.com', 'saqina-house.vercel.app']);

export function sameStorefrontOrigin({host, origin}) {
  return storefrontHosts.has(host) && origin === 'https://' + host;
}
