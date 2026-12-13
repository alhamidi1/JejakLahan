import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/**': ['./fixtures/**/*'],
  },
};

export default nextConfig;
