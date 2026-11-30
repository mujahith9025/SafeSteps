import { createClient } from '@supabase/supabase-js'
import * as fs from 'fs'
import * as path from 'path'

// Helper to manually load .env.local if not already populated in environment
function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim()
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '')
        if (!process.env[key]) {
          process.env[key] = val
        }
      }
    }
  }
}

loadEnv()

async function main() {
  const args = process.argv.slice(2)

  if (args.length < 2) {
    console.error('Usage: npm run set-role -- <email> <role>')
    console.error('Allowed roles: user | clinician | admin')
    console.error('Example: npm run set-role -- ananya@example.com admin')
    process.exit(1)
  }

  const [email, targetRole] = args
  const validRoles = ['user', 'clinician', 'admin']

  if (!validRoles.includes(targetRole.toLowerCase())) {
    console.error(`Invalid role: "${targetRole}". Must be one of: ${validRoles.join(', ')}`)
    process.exit(1)
  }

  const role = targetRole.toLowerCase() as 'user' | 'clinician' | 'admin'

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local')
    process.exit(1)
  }

  console.log(`Connecting to Supabase at: ${supabaseUrl}`)
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  console.log(`Looking up user by email: ${email}...`)
  const { data: usersData, error: listError } = await supabase.auth.admin.listUsers()

  if (listError) {
    console.error('Failed to list auth users:', listError.message)
    process.exit(1)
  }

  const user = usersData.users.find(
    u => u.email?.toLowerCase() === email.toLowerCase()
  )

  if (!user) {
    console.error(`No auth user found with email: ${email}`)
    console.error('Please ensure the user has signed up before assigning a role.')
    process.exit(1)
  }

  console.log(`User found: ${user.id} (${user.email}). Setting role to "${role}"...`)

  // Check existing profile
  const { data: existingProfile, error: fetchError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const oldRole = existingProfile?.role || 'user'

  const { error: updateError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        role,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )

  if (updateError) {
    console.error('Failed to update role in profiles table:', updateError.message)
    process.exit(1)
  }

  // Also log to role_changes table
  try {
    await supabase.from('role_changes').insert({
      changed_by: null, // Service role script
      target_user: user.id,
      old_role: oldRole,
      new_role: role,
    })
  } catch (auditErr) {
    console.warn('Note: role_changes log could not be written (migration may not yet be run):', auditErr)
  }

  console.log(`✅ Successfully updated role for ${user.email} (${user.id}): "${oldRole}" -> "${role}"`)
}

main().catch(err => {
  console.error('Unhandled error setting role:', err)
  process.exit(1)
})
