# Vibe Coding Dashboard

<p align="center">
  <img src="./docs/readme-hero.svg" width="100%" alt="Vibe Coding Dashboard — Team projects &amp; monthly progress tracking" />
</p>

<p align="center">
  <a href="#overview">Overview</a> &nbsp;·&nbsp; <a href="#prerequisites">Prerequisites</a> &nbsp;·&nbsp; <a href="#getting-started">Getting Started</a> &nbsp;·&nbsp; <a href="#demo-accounts">Demo Accounts</a>
</p>

**Team project planning and monthly progress tracking.**

## Overview

This is a full-stack dashboard for tracking the Vibe Coding Team's monthly cycle:
- **Backend:** Node.js, Express, Prisma, SQLite
- **Frontend:** React, TypeScript, Vite, Tailwind CSS

## Prerequisites

- Node.js (v18+ recommended)
- npm

## Getting Started

1. **Install Dependencies**
   ```bash
   # Install backend dependencies
   cd backend
   npm install

   # Install frontend dependencies
   cd ../frontend
   npm install
   ```

2. **Database Setup**
   ```bash
   cd backend
   # Copy .env.example to .env
   cp .env.example .env

   # Push schema and generate Prisma client
   npx prisma db push
   npx prisma generate

   # Seed the database with demo team & data
   npm run seed
   ```

3. **Start the Application**
   ```bash
   # In backend directory:
   npm run dev

   # In frontend directory:
   npm run dev
   ```

## Demo Accounts
After seeding, use the following credentials:
- **Team Lead:** `lead@demo.com` (password: `password`)
- **Co-Lead:** `colead@demo.com` (password: `password`)
- **Member:** `member1@demo.com` to `member5@demo.com` (password: `password`)
