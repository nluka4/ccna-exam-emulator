
FROM node:20-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .
RUN npx prisma generate

EXPOSE 4000

# Apply any pending migrations, seed if empty, then start the dev server with hot reload.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && npm run dev"]


FROM node:20-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .
RUN npx prisma generate

EXPOSE 4000
