'use client';

import {surveyPath} from '../lib/survey/paths';
import Image from 'next/image';
import {useEffect, useState, type Ref} from 'react';
import {letters, type Question} from '../lib/survey/banks';
import {demoPortrait} from './demo-portraits';
import QuestionOptions from './question-options';

type Props = {
  question: Question;
  selected: number | null;
  title: string;
  id?: string;
  heading?: Ref<HTMLHeadingElement>;
  review?: boolean;
  disabled?: boolean;
  onSelect?: (index: number) => void;
};

function parseLine(text: string) {
  if (/^你说[：:]\s*[_＿]*$/.test(text)) return {kind: 'choice'} as const;
  const speech = /^([^：:。！？“”]{1,40})[：:]\s*(.+)$/.exec(text);
  if (speech) return {kind: 'speech', speaker: speech[1], words: speech[2]} as const;
  return {kind: 'scene', text} as const;
}

const voices = [
  [/母亲|妈妈|^妈$|阿姨|姑妈|姑姑/, 'mom'],
  [/父亲|爸爸|^爸$|姑父|叔叔/, 'dad'],
  [/医生|教授|辅导员/, 'doctor'],
  [/护士/, 'nurse'],
  [/民警|警察|保安/, 'police'],
  [/维修|师傅|工人|快递|环卫/, 'worker'],
  [/地勤|前台|乘务|服务员/, 'attendant'],
  [/主持人|主讲人|老板/, 'host'],
  [/室友|组员|同事|邻居/, 'roommate'],
  [/司机|队长|队友/, 'friendRide'],
  [/朋友|闺蜜|女儿|同伴/, 'friendPhone'],
  [/房东|迟到者|插队|后排大哥/, 'debtor'],
] as const;

const speakerRole = (speaker: string) => speaker.split(/[（(]/)[0].trim();

function avatar(role: string) {
  return voices.find(([pattern]) => pattern.test(role))?.[1]
    ?? ((role.codePointAt(0) ?? 0) % 2 ? 'classmate' : 'friendPhone');
}

const graphemes = new Intl.Segmenter('zh', {granularity: 'grapheme'});
const characters = (text: string) => Array.from(graphemes.segment(text), item => item.segment);

function TypedText({chars, interval, delay}: {chars: string[]; interval: number; delay: number}) {
  return <>
    <span className="dialogue-readable">{chars.join('')}</span>
    <span aria-hidden="true">{chars.map((char, index) =>
      <span className="dialogue-char" style={{animationDelay: `${delay + index * interval}ms`}}
        key={index}>{char}</span>)}</span>
  </>;
}

export default function QuestionDialogue({question, selected, title, id, heading, review, disabled, onSelect}: Props) {
  const lines = question.stem.split(/\r?\n/).map(line => parseLine(line.trim()));
  const isConversation = lines.some(line => line.kind === 'choice'
    || (line.kind === 'speech' && /^[“「『"']/.test(line.words)));
  const portrait = lines[0]?.kind === 'scene' ? demoPortrait(lines[0].text) : undefined;
  const lead = lines.findIndex(line => line.kind === 'speech' &&
    (portrait ? speakerRole(line.speaker) === portrait[1] : !/^你(?:说|[（(]|$)/.test(line.speaker)));
  let elapsed = 0;
  const speechLines = lines.map(line => line.kind === 'speech' ? characters(line.words) : []);
  const interval = Math.min(26, 3650 / Math.max(1, speechLines.reduce((total, chars) => total + chars.length, 0)));
  const timedLines: {chars: string[]; start: number}[] = [];
  for (const chars of speechLines) {
    timedLines.push({chars, start: elapsed});
    if (chars.length) elapsed += chars.length * interval + 110;
  }
  const [revealed, setRevealed] = useState(false);
  const [alreadyAnswered] = useState(selected !== null);
  const playing = isConversation && !review && !alreadyAnswered && elapsed > 0 && !revealed;

  useEffect(() => {
    if (!playing) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reveal = () => setRevealed(true);
    const motionChange = (event: MediaQueryListEvent) => {
      if (event.matches) reveal();
    };
    const timer = window.setTimeout(reveal, motion.matches ? 0 : elapsed);
    motion.addEventListener('change', motionChange);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener('change', motionChange);
    };
  }, [elapsed, playing]);

  const Heading = review ? 'h3' : 'h1';
  const options = onSelect && id && <QuestionOptions options={question.options} selected={selected}
    labelledBy={id} onSelect={onSelect} disabled={disabled || playing}/>;

  if (!isConversation) {
    return <>
      <Heading className="prompt question-stem" id={id} tabIndex={-1} ref={heading}>{question.stem}</Heading>
      {options}
    </>;
  }

  return <>
    <div className="dialogue">
      <div className="dialogue-heading">
        <Heading className="dialogue-title" id={id} tabIndex={-1} ref={heading}>{title}</Heading>
        {playing && <button type="button" className="dialogue-skip" onClick={() => {
          setRevealed(true);
          if (id) document.getElementById(id)?.focus({preventScroll: true});
        }}>立即显示全文</button>}
      </div>
      {lines.map((line, i) => {
        if (line.kind === 'scene') return <p key={i} className="scene-copy">{line.text}</p>;
        const speaker = line.kind === 'choice' ? '你' : line.speaker;
        const mine = /^你(?:说|[（(]|$)/.test(speaker);
        const empty = line.kind === 'choice' && selected === null;
        const words = line.kind === 'speech' ? line.words
          : selected === null ? '在下方选择你的回复' : question.options[selected];
        const typing = playing && line.kind === 'speech';
        const reply = line.kind === 'choice' && selected !== null && !review;
        const role = speakerRole(speaker);
        const asset = mine ? 'you' : portrait && role === portrait[1] ? portrait[0] : avatar(role);
        return <div key={i} className={mine ? 'speech-row mine' : 'speech-row'}>
          <Image className={i === lead ? 'speech-avatar portrait-lead' : 'speech-avatar'}
            src={surveyPath(`/avatars/${asset}.svg`)} alt="" unoptimized loading="eager"
            width={mine ? 64 : 220} height={mine ? 64 : 240}/>
          <div className={mine ? 'speech mine' : 'speech'}>
            <strong>{reply ? `你的选择 · ${letters[selected]}` : speaker}</strong>
            <p className={empty ? 'unfilled' : undefined}>{typing
              ? <TypedText chars={timedLines[i].chars} interval={interval} delay={timedLines[i].start}/>
              : reply ? <TypedText key={selected} chars={characters(words)} interval={Math.min(22, 1500 / words.length)} delay={0}/>
              : words}</p>
          </div>
        </div>;
      })}
    </div>
    {options}
  </>;
}
