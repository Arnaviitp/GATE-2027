import React, { useMemo } from 'react';
import { renderMathHtml } from '../utils/renderMath';

interface MathHtmlProps {
  html: string;
  className?: string;
  inline?: boolean;
}

export const MathHtml: React.FC<MathHtmlProps> = React.memo(({ html, className = '', inline = false }) => {
  const rendered = useMemo(() => renderMathHtml(html), [html]);
  if (inline) {
    return <span className={`math-html ${className}`} dangerouslySetInnerHTML={{ __html: rendered }} />;
  }
  return <div className={`math-html ${className}`} dangerouslySetInnerHTML={{ __html: rendered }} />;
});

interface SvgDiagramProps {
  svg: string;
}

export const SvgDiagram: React.FC<SvgDiagramProps> = React.memo(({ svg }) => {
  return (
    <div className="diagram-container" aria-label="Question Diagram">
      <div className="diagram-canvas" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
});
