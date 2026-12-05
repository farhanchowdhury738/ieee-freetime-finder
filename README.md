# FreeTime Finder

A full-stack web application developed for the IEEE AIUB Student Branch to simplify member availability tracking, task assignment, and event coordination.

The platform automatically calculates members' free time based on their academic schedules, reducing manual work and dependency on Excel sheets.

## Features

- Member schedule submission and management
- Automatic free time calculation
- Student ID-based search
- Day-wise availability tracking
- Role-based access control
- Admin dashboard and activity tracking
- Responsive user interface

## Technologies Used

- **Frontend:** Next.js, React.js, TypeScript, Tailwind CSS
- **Backend:** Next.js API Routes, Node.js
- **Database:** Supabase (PostgreSQL)
- **Deployment:** Vercel

## Getting Started

### Prerequisites

- Node.js (LTS)
- npm
- Git
- Supabase account

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/farhanchowdhury738/ieee-freetime-finder.git
cd ieee-freetime-finder
```

**2. Install dependencies**

```bash
npm ci
```

**3. Configure environment variables**

Create a `.env.local` file in the project root directory.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_EMAILS=
ACCESS_SESSION_SECRET=
```

**4. Configure the database**

Set up a Supabase project with the required database tables and policies.

**5. Run the application**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> Never commit your `.env.local` file or expose secret keys.

## Live Demo

[Visit FreeTime Finder](https://ieee-freetime-finder.vercel.app/)

## Organization

Developed for **IEEE AIUB Student Branch**.
