import { useEffect, useState } from 'react'
import { api } from './api.ts'
import { report } from './store.ts'

export function ClaudeCode() {
  const [command, setCommand] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => { api.status().then(s => setCommand(s.claudeCommand), report) }, [])
  return (
    <section>
      <h3>Claude Code</h3>
      <p className="note">Lets Claude Code see what you have selected, compile, and work with your references. Run this once in a terminal, then start claude in a project's folder. What Claude reads is sent to Anthropic.</p>
      <code className="command">{command}</code>
      <div className="inline"><button className="button" disabled={!command} onClick={() => navigator.clipboard.writeText(command).then(() => setCopied(true), report)}>{copied ? 'Copied' : 'Copy command'}</button></div>
    </section>
  )
}
