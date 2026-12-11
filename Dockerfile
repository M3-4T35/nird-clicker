FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY index.js pseudoFilter.js ./
COPY public ./public
USER node
EXPOSE 3000
CMD ["node", "index.js"]
