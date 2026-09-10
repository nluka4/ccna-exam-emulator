FROM node:20-alpine
WORKDIR /app
<<<<<<< HEAD
 
COPY package.json package-lock.json* ./
RUN npm install
 
COPY . .
 
EXPOSE 5173
 
CMD ["npm", "run", "dev"]
=======

COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev"]
>>>>>>> origin/main
