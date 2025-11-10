import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { library } from '@fortawesome/fontawesome-svg-core';

// Add the icons to the library
library.add(faCheck);

const ProgressBar = ({ currentStep, totalSteps, isReadOnly, onStepClick }) => {
  const steps = [
    'Basic Information',
    'General Particulars',
    'Manning Requirements',
    'Certificates',
    'Officers & Crew'
  ];

  const isStepCompleted = (stepNumber) => {
    return stepNumber < currentStep;
  };

  return (
    <div className="progress-bar">
      <div className="progress-bar-steps">
        {steps.map((label, index) => {
          const stepNumber = index + 1;
          const isCompleted = isStepCompleted(stepNumber);
          const isActive = stepNumber === currentStep;
          const isClickable = isReadOnly;

          return (
            <div
              key={stepNumber}
              className={`step-container ${isClickable ? 'clickable' : ''} ${isActive ? 'current' : ''}`}
              onClick={() => isClickable && onStepClick(stepNumber)}
              style={{ cursor: isClickable ? 'pointer' : 'default' }}
            >
              <div className={`step-number ${isActive ? 'active' : ''}`}>
                {isCompleted ? (
                  <FontAwesomeIcon icon={faCheck} className="check-icon" />
                ) : (
                  stepNumber
                )}
              </div>
              <div className={`step-label ${isActive ? 'active' : ''}`}>
                {label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ProgressBar;