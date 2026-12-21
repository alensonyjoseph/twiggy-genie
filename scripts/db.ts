import {
  readFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  unlinkSync,
  readdirSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import pg from 'pg'

async function main() {
  mkdirSync('private', { recursive: true })
  if (process.argv.includes('--local')) {
    const bin = readdirSync('node_modules/@embedded-postgres', { recursive: true })
      .map(String)
      .find((p) => p.endsWith('initdb.exe'))
    if (!bin) throw Error('Local bootstrap requires Windows x64. Else provide DATABASE_URL.')
    const exe = (n: string) =>
      resolve('node_modules/@embedded-postgres', bin.replace('initdb.exe', n + '.exe'))
    const data = resolve('private/pg')
    if (!existsSync('private/test.env')) {
      const password = randomBytes(28).toString('hex')
      writeFileSync(
        'private/test.env',
        'DATABASE_URL=postgresql://postgres:' +
          password +
          '@127.0.0.1:55188/twiggy_test\nAPP_ORIGIN=http://127.0.0.1:3188\nMODEL_URL=http://127.0.0.1:11434/v1\nMODEL_NAME=llama3.1:8b-instruct-q4_K_S\n',
        { flag: 'wx' },
      )
    }
    process.loadEnvFile('private/test.env')
    const url = new URL(process.env.DATABASE_URL!)
    if (url.hostname !== '127.0.0.1' || url.port !== '55188' || url.pathname !== '/twiggy_test')
      throw Error('Refusing local setup with a different target')
    if (!existsSync(join(data, 'PG_VERSION'))) {
      const pass = resolve('private/pg-password.tmp')
      writeFileSync(pass, url.password, { flag: 'wx' })
      try {
        execFileSync(
          exe('initdb'),
          [
            '-D',
            data,
            '-U',
            'postgres',
            '--pwfile=' + pass,
            '--auth=scram-sha-256',
            '-E',
            'UTF8',
            '--locale=C',
          ],
          { stdio: 'inherit' },
        )
      } finally {
        unlinkSync(pass)
      }
    }
    if (!existsSync(join(data, 'postmaster.pid')))
      execFileSync(
        exe('pg_ctl'),
        ['-D', data, '-l', resolve('private/pg.log'), '-o', '-p 55188 -h 127.0.0.1', '-w', 'start'],
        { stdio: 'inherit' },
      )
    url.pathname = '/postgres'
    const admin = new pg.Client({ connectionString: url.toString() })
    await admin.connect()
    if (!(await admin.query("select 1 from pg_database where datname='twiggy_test'")).rowCount)
      await admin.query('CREATE DATABASE twiggy_test')
    if (!(await admin.query("select 1 from pg_database where datname='twiggy_official'")).rowCount)
      await admin.query('CREATE DATABASE twiggy_official')
    await admin.end()
    if (!existsSync('.env.local'))
      writeFileSync(
        '.env.local',
        readFileSync('private/test.env', 'utf8')
          .replace('/twiggy_test', '/twiggy_official')
          .replace(':3188', ':3189'),
        { flag: 'wx' },
      )
    const test = new pg.Client({ connectionString: process.env.DATABASE_URL })
    await test.connect()
    try {
      await test.query(readFileSync('schema.sql', 'utf8'))
    } finally {
      await test.end()
    }
    process.env.DATABASE_URL = process.env.DATABASE_URL!.replace('/twiggy_test', '/twiggy_official')
  } else if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  if (!process.env.DATABASE_URL) throw Error('Missing DATABASE_URL')
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    await db.query(readFileSync('schema.sql', 'utf8'))
    console.log('Schema ready', (await db.query('select current_database(),version()')).rows[0])
  } finally {
    await db.end()
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
