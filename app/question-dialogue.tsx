import type {Ref} from 'react';
import type {Question} from '../lib/survey/banks';

type Props = {
  question: Question;
  selected: number | null;
  title: string;
  id?: string;
  heading?: Ref<HTMLHeadingElement>;
  review?: boolean;
};

function parseLine(text: string) {
  if (/^你说[：:]\s*[_＿]*$/.test(text)) return {kind: 'choice'} as const;
  const speech = /^([^：:。！？“”]{1,40})[：:]\s*(.+)$/.exec(text);
  if (speech) return {kind: 'speech', speaker: speech[1], words: speech[2]} as const;
  return {kind: 'scene', text} as const;
}

export default function QuestionDialogue({question, selected, title, id, heading, review}: Props) {
  const lines = question.stem.split(/\r?\n/).map(line => parseLine(line.trim()));
  const Heading = review ? 'h3' : 'h1';
  const isConversation = lines.some(line => line.kind === 'choice'
    || (line.kind === 'speech' && /^[“「『"']/.test(line.words)));
  if (!isConversation) {
    return <Heading className="prompt question-stem" id={id} tabIndex={-1} ref={heading}>{question.stem}</Heading>;
  }
  return <div className="dialogue">
    <Heading className="dialogue-title" id={id} tabIndex={-1} ref={heading}>{title}</Heading>
    {lines.map((line, i) => {
      if (line.kind === 'scene') return <p key={i} className="scene-copy">{line.text}</p>;
      const choice = line.kind === 'choice';
      const mine = choice || /^你(?:说|[（(]|$)/.test(line.speaker);
      const empty = choice && selected === null;
      return <div key={i} className={'speech' + (mine ? ' mine' : '')}>
        <strong>{choice ? '你' : line.speaker}</strong>
        <p className={empty ? 'unfilled' : undefined}>{choice
          ? selected === null ? '在下方选择你的回复' : question.options[selected]
          : line.words}</p>
      </div>;
    })}
  </div>;
}
