const PROVIDERS: Record<string, string> = {
  email: 'Email',
  github: 'GitHub',
  google: 'Google',
};

export const providerLabel = (value: string): string =>
  PROVIDERS[value.toLowerCase()] || value.charAt(0).toUpperCase() + value.slice(1);
