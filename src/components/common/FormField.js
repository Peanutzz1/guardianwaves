import React from 'react';

const FormField = ({ field, value, onChange, validation, disabled }) => {
  const {
    id,
    label,
    type,
    min,
    max,
    step,
    defaultValue,
    required
  } = field;

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        type={type}
        id={id}
        name={id}
        value={value || defaultValue || ''}
        onChange={onChange}
        className={validation[id] ? 'error' : ''}
        disabled={disabled || field.disabled}
        min={min}
        max={max}
        step={step}
        required={required}
      />
      {validation[id] && <span className="error-text">{validation[id]}</span>}
    </div>
  );
};

export default FormField;
