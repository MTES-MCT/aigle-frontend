import clsx from 'clsx';
import React, { ReactNode, useId, useRef, useState } from 'react';
import classes from './index.module.scss';

interface ComponentProps {
    label: ReactNode;
    // formats and size, as the DSFR asks: « Taille maximale : 5 Mo. Format supporté : csv. »
    hint?: ReactNode;
    accept?: string;
    error?: ReactNode;
    disabled?: boolean;
    // the file chosen, or null when cleared (the input is reset so the same file can be picked again)
    onFile: (file: File | null) => void;
    file?: File | null;
    className?: string;
}

/**
 * The DSFR file upload (`fr-upload-group`) with a drop zone around it: a file dragged anywhere
 * on the zone is taken as if picked. One file at a time.
 */
const Component: React.FC<ComponentProps> = ({
    label,
    hint,
    accept,
    error,
    disabled,
    onFile,
    file,
    className,
}: ComponentProps) => {
    const id = `upload-${useId()}`;
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);

    return (
        <div
            className={clsx(
                'fr-upload-group',
                !!error && 'fr-upload-group--error',
                disabled && 'fr-upload-group--disabled',
                classes.zone,
                dragging && classes.dragging,
                className,
            )}
            onDragOver={(event) => {
                if (disabled) return;
                event.preventDefault();
                setDragging(true);
            }}
            onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setDragging(false);
                }
            }}
            onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (disabled) return;
                const dropped = event.dataTransfer.files?.[0];
                if (dropped) onFile(dropped);
            }}
        >
            <label className="fr-label" htmlFor={id}>
                {label}
                {hint ? <span className="fr-hint-text">{hint}</span> : null}
            </label>
            <input
                ref={inputRef}
                className="fr-upload"
                type="file"
                id={id}
                accept={accept}
                disabled={disabled}
                aria-describedby={`${id}-messages`}
                onChange={(event) => {
                    onFile(event.currentTarget.files?.[0] ?? null);
                    // the same file picked again after a fix must fire a change
                    event.currentTarget.value = '';
                }}
            />
            <p className={clsx('fr-text--sm', classes.status)} aria-live="polite">
                {file ? (
                    <>
                        <span className="fr-icon-file-line fr-icon--sm" aria-hidden="true" /> {file.name}
                    </>
                ) : (
                    'Ou glissez-déposez le fichier ici.'
                )}
            </p>
            <div className="fr-messages-group" id={`${id}-messages`} aria-live="polite">
                {error ? <p className="fr-message fr-message--error">{error}</p> : null}
            </div>
        </div>
    );
};

export default Component;
