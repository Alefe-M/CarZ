/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Gera .next/standalone com apenas as dependências de runtime (imagem Docker enxuta).
  output: "standalone",
};

export default nextConfig;
