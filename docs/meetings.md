# Meetings that listen

Design, 28 December 2026. Nothing here is built. The last section says what was checked and what was not.

## What it does

Rookery listens to a meeting on the person's computer, writes down every word with who said it, and keeps notes while the meeting goes on. An agent can sit in the meeting as an expert. It does not speak: it adds to the notes. When the meeting ends, the full text, a summary, the decisions and the tasks are ready, and the person reads them before anything is sent.

## Two layers

Hearing and thinking are separate. Hearing is a stream and must never stop. Thinking is a Skein flow that anybody can read and change.

```mermaid
flowchart LR
  mic[Microphone and the sound of this computer] --> ear
  subgraph ear[The ear: always on]
    cap[Capture] --> stt[Speech to text]
    stt --> spk[Who speaks]
    spk --> log[(Transcript log)]
  end
  log -->|records after a position| drv[Driver: transcript]
  subgraph flow[The mind: a Skein flow]
    drv --> notes[Update the notes]
    notes --> exp[Ask the expert agent]
    exp --> notes
    notes --> endq{Ended?}
    endq -->|no, at most N times| drv
    endq -->|yes| sum[Summary, decisions, tasks]
  end
  sum --> docs[Documents and the Board]
  classDef main fill:#FF8A5C,stroke:#C4481A,color:#0C2029,stroke-width:2px
  class log main
```

### The ear

A service that runs for as long as the meeting does. In Rookery it is a plugin of the harness; a flow that runs alone can start the same thing with `SERVE` in its `BACKGROUND`.

- **Capture.** The microphone is the person. The sound of the computer is everybody else. That split alone already separates "me" from "them" without any model.
- **Speech to text** is a seam with several providers, each a plugin:
  1. Apple's on-device model on a Mac with macOS 26. Nothing leaves the computer. Its launch list of languages has no Persian.
  2. A model outside, reached through Huginn or with the person's own key, for Persian and for other systems. The sound leaves the computer, and the meeting page says so before it starts.
  3. A small model that Skein serves locally, where one is good enough.
- **Who speaks.** Labels are stable within one meeting (`speaker 1`, `speaker 2`). A person can name a label once. Voice prints, if they are ever kept, stay on the person's computer.
- **The transcript log** is one append-only file for the meeting. Each record has a number, a start and an end time, a speaker label and the text. A record is written once and never changed; a correction is a new record that names the one it replaces.

### The mind

A flow. Every pass it takes the records it has not seen, updates the notes, and asks the expert when there is something for it. The loop has a cap, because Skein refuses a `GO` that can come back to its own line without one.

```skein
FLOW: Follow a meeting

  BACKGROUND:
    SERVE the ear [ear]

  SCENARIO: Main
    START the meeting {input.meeting} begins
    GO and follow it [Follow]

  SCENARIO: Follow
    WAIT for new words in {input.meeting}
      TIMEOUT 5 min
      AS [words]
    THEN add {words.records} to the notes of {input.meeting}
    AND ask the expert {config.expert} about {words.records}
      AS [advice]
    AND add {advice.notes} to the notes of {input.meeting} as the expert
    ON the meeting has [ended]
      GO and close it [Close]
    GO back to [Follow] AT MOST 240 TIMES

  SCENARIO: Close
    THEN write the summary of {input.meeting}
    AND make a task for each decision of {input.meeting}
    WAIT for approval from {input.owner}
    THEN put the summary in Documents and the tasks on the Board
```

The flow above shows the shape. Its sentences are steps that do not exist yet.

## The driver `transcript`

The owner's idea: each read gives every record since the last read.

- `read(meeting, after)` returns the records with a number greater than `after`, and the number of the last one.
- The position is kept in the driver's store of the run (`self.store`, on disk under the run folder), so the next pass goes on where the last one stopped and a resumed run does too.
- The position moves only when the step that read the records has finished. A step that failed after reading reads the same records again. A record is therefore handled at least once, and the step that adds to the notes must not add the same record twice: it keys what it writes by the record's number.
- `WAIT for new words` is a check that is done when at least one new record is there, or when the meeting has ended. Its poll is set short for a meeting, for example 15 seconds.

## The expert

An agent joins a meeting with one role, for example security. It gets the new records and the notes so far, and nothing else of the person's. It answers with notes, each tied to the record it is about. It never speaks in the meeting and never sends a message.

Its notes are shown apart from the people's words, with its name and role, so nobody takes them for something that was said.

## What the person sees

- Before: which language, which provider, and whether the sound leaves this computer.
- During: the words as they come, who said them, the notes, and the expert's notes beside them.
- A line that everyone in the meeting was told that it is written down. This is not a setting.
- After: the full text, the summary, the decisions, the tasks, and a draft of a message. The person sends it.

## Limits

- The expert is one pass behind: 15 to 60 seconds. That is fine for notes and too slow for talk.
- Two people in one room on one microphone need a model to tell them apart. The split of microphone and computer sound does not do it.
- A meeting of two hours is several hundred passes. How the journal of a run behaves at that size is not known.
- On a phone in the background a web page cannot listen.

## What was checked

Read in the source of Skein: services of a run and `SERVE` (docs 17 and 20), the cap of `GO` (`AT MOST n TIMES`, problem `P013`), `WAIT` with `begin` and `check` and its poll (docs 03), and the store of a driver (docs 08). Read about Apple's speech API: the developer documentation and a write-up of its launch languages.

Not checked: whether a value from one pass of a `GO` loop can be read in the next; the journal at several hundred passes; today's list of Apple's languages; any model for Persian speech. Nothing was run.
