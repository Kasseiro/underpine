import { useState } from 'react'
import type { Status } from '../shared/types.ts'
import { Dialog } from './Dialog.tsx'
import { report, type ProjectStore } from './store.ts'

function Command({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return <>
    <code className="command">{text}</code>
    <button className="button" aria-label={label} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), report)}>{copied ? 'Copied' : 'Copy'}</button>
  </>
}

/** The button for the top of a screen, and the instructions behind it. */
export function ClaudeCode({ status, project }: { status: Status; project?: ProjectStore }) {
  const [open, setOpen] = useState(false)
  const folder = project && `${status.projectsFolder}/${project.name}`.replaceAll("'", "'\\''")
  return <>
    <button className="button claude" onClick={() => setOpen(true)}>Claude Code</button>
    {open && <Dialog title="Work with Claude Code" onClose={() => setOpen(false)}>
      <div className="connect">
        <p>Claude can edit your document while you watch, see what you have selected, compile and fix errors, and look after your references. It runs in a terminal on your own Claude plan.</p>
        <ol>
          <li><h3>Connect it, once</h3><p className="note">Install <a href="https://claude.com/claude-code" target="_blank" rel="noreferrer">Claude Code</a>, then run this in a terminal.</p><Command text={status.claudeCommand} label="Copy the command that connects it" /></li>
          <li><h3>Start it in {project ? 'this project' : 'a project'}</h3>{folder
            ? <><p className="note">Keep Underpine open next to it. Do this only in projects from people you trust, because Claude also follows settings and instructions it finds in the folder.</p>{!!project.claudeFiles.length && <p>This project has some: <strong>{project.claudeFiles.join(', ')}</strong>. If you did not put them there, look through them first.</p>}<Command text={`cd '${folder}' && claude`} label="Copy the command that starts it" /></>
            : <p className="note">Open a project and press Claude Code there to get the command for it.</p>}</li>
          <li><h3>Ask for something</h3><ul><li>Shorten the paragraph I selected</li><li>Fix the errors</li><li>Add the paper with this DOI and cite it here</li></ul></li>
        </ol>
        <p className="note">What Claude reads is sent to Anthropic. Nothing is shared unless you connect it.</p>
      </div>
    </Dialog>}
  </>
}
