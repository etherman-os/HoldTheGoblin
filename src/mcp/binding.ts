// Binding host names are deliberately exact; do not treat arbitrary DNS names as loopback.
export function isMcpLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}
