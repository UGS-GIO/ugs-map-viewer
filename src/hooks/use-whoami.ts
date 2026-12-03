/**
 * The IAP-authenticated reviewer, from review-serving's `/whoami` endpoint (IAP injects the email header;
 * the endpoint echoes it). Same-origin behind IAP — no token needed. Returns null email outside IAP
 * (e.g. a public/preview build where `/whoami` 404s), so the review UI simply stays hidden there.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

const whoamiSchema = z.object({ email: z.string(), user: z.string() });

export function useWhoami() {
  const { data } = useQuery({
    queryKey: ['whoami'],
    queryFn: async () => {
      const res = await fetch('/whoami');
      if (!res.ok) return null;
      const parsed = whoamiSchema.safeParse(await res.json().catch(() => null));
      return parsed.success ? parsed.data : null;
    },
    retry: false,
    staleTime: Infinity,
  });
  return { email: data?.email ?? null, user: data?.user ?? null };
}
