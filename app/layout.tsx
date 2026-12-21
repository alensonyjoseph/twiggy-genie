import type { ReactNode } from 'react'
export const metadata = { title: 'Twiggy Genie', description: 'Find a meal that fits your day.' }
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
