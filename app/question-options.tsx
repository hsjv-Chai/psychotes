import {letters} from '../lib/survey/banks';

type Props = {
  options: string[];
  selected: number | null;
  labelledBy: string;
  onSelect: (index: number) => void;
  disabled?: boolean;
};

export default function QuestionOptions({options, selected, labelledBy, onSelect, disabled}: Props) {
  return <fieldset aria-labelledby={labelledBy} disabled={disabled}>
    {options.map((option, index) => (
      <label className={selected === index ? 'option selected' : 'option'} key={index}>
        <input type="radio" name="answer" checked={selected === index} onChange={() => onSelect(index)}/>
        <b>{letters[index]}</b><span>{option}</span>
      </label>
    ))}
  </fieldset>;
}
