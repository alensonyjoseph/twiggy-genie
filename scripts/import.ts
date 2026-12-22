import { seed } from './official'
import { pool } from '../src/db'
seed()
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
  .finally(() => pool().end())
