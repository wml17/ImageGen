import { useId } from 'react';
import { RATIOS } from '../../supabase/functions/_shared/prompt-core/index.ts';

export interface ChoiceOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

interface ChoiceGroupProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (id: T) => void;
  requiredMark?: string;
  error?: string;
  ratio?: boolean;
  disabled?: boolean;
}

export function ChoiceGroup<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  requiredMark,
  error,
  ratio = false,
  disabled = false,
}: ChoiceGroupProps<T>) {
  const groupId = useId();
  const errorId = `${groupId}-error`;

  return (
    <fieldset
      className={`choice-group${error ? ' has-error' : ''}`}
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="choice-legend">
        <span>{legend}</span>
        {requiredMark && <span className="choice-required">{requiredMark}</span>}
      </legend>

      <div className="choice-list" data-testid={`choice-${name}`}>
        {options.map((option) => {
          const checked = option.id === value;
          const ratioStyle =
            ratio && option.id in RATIOS
              ? {
                  aspectRatio: `${RATIOS[option.id as keyof typeof RATIOS].width} / ${
                    RATIOS[option.id as keyof typeof RATIOS].height
                  }`,
                }
              : undefined;

          return (
            <label
              className={`choice${checked ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
              key={option.id}
            >
              <input
                className="choice-input"
                type="radio"
                name={name}
                value={option.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(option.id)}
              />
              <span className="choice-chip">
                {ratio && <span className="choice-ratio-glyph" style={ratioStyle} aria-hidden="true" />}
                <span className="choice-label">{option.label}</span>
                <span className="choice-check" aria-hidden="true">
                  ✓
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {error && (
        <p className="choice-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
