import React, { useId, useReducer, useState } from 'react';

import { FieldMessages } from '@/components/dsfr/Input';
import LinkExtension from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import { Editor, EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import clsx from 'clsx';
import classes from './index.module.scss';

interface ComponentProps {
    label: string;
    description?: React.ReactNode;
    initialContent: string;
    onChange: (html: string) => void;
    error?: React.ReactNode;
}

interface ToolProps {
    label: string;
    icon: string;
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
}

// An icon-only DSFR tertiary button; `aria-pressed` for the marks that toggle.
const Tool: React.FC<ToolProps> = ({ label, icon, active, disabled, onClick }) => (
    <button
        type="button"
        className={clsx('fr-btn fr-btn--tertiary-no-outline fr-btn--sm', icon, classes.tool)}
        title={label}
        aria-pressed={active}
        disabled={disabled}
        // keeps the editor's selection: a button taking the focus would collapse it
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
    >
        {label}
    </button>
);

const LinkForm: React.FC<{ editor: Editor; onDone: () => void }> = ({ editor, onDone }) => {
    const id = useId();
    const current = editor.getAttributes('link');
    const [href, setHref] = useState<string>(current.href ?? 'https://');
    // as the Mantine editor did: a link opens in the same tab unless asked
    const [external, setExternal] = useState<boolean>(current.href ? current.target === '_blank' : false);
    const apply = () => {
        const url = href.trim();
        if (!url || url === 'https://') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
        } else {
            editor
                .chain()
                .focus()
                .extendMarkRange('link')
                .setLink({ href: url, target: external ? '_blank' : null })
                .run();
        }
        onDone();
    };

    return (
        <div className={classes['link-form']}>
            <label className="fr-label fr-sr-only" htmlFor={id}>
                Adresse du lien
            </label>
            <input
                id={id}
                className="fr-input"
                type="url"
                value={href}
                autoFocus
                onChange={(event) => setHref(event.currentTarget.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        apply();
                    } else if (event.key === 'Escape') {
                        event.preventDefault();
                        onDone();
                        editor.commands.focus();
                    }
                }}
            />
            <div className={`fr-checkbox-group fr-checkbox-group--sm ${classes.external}`}>
                <input
                    type="checkbox"
                    id={`${id}-external`}
                    checked={external}
                    onChange={(event) => setExternal(event.currentTarget.checked)}
                />
                <label className="fr-label" htmlFor={`${id}-external`}>
                    Nouvel onglet
                </label>
            </div>
            <button type="button" className="fr-btn fr-btn--sm" onClick={apply}>
                Appliquer
            </button>
            <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--tertiary"
                onClick={() => {
                    onDone();
                    editor.commands.focus();
                }}
            >
                Annuler
            </button>
        </div>
    );
};

// Only what the API keeps: paragraphs, emphasis, lists and links (see aigle-api core/utils/html.py).
const Component: React.FC<ComponentProps> = ({ label, description, initialContent, onChange, error }) => {
    const id = `rich-text-${useId()}`;
    const [linkFormShown, setLinkFormShown] = useState(false);
    // the toolbar reflects the selection: re-render on every editor transaction
    const [, forceRender] = useReducer((count: number) => count + 1, 0);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: false,
                blockquote: false,
                code: false,
                codeBlock: false,
                horizontalRule: false,
            }),
            Underline,
            LinkExtension.configure({ openOnClick: false }),
        ],
        content: initialContent,
        editorProps: {
            attributes: {
                'aria-labelledby': `${id}-label`,
                'aria-describedby': `${id}-messages`,
                'aria-multiline': 'true',
                role: 'textbox',
            },
        },
        onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
        onTransaction: () => forceRender(),
    });

    return (
        <div className={clsx('fr-input-group', !!error && 'fr-input-group--error')}>
            <span id={`${id}-label`} className="fr-label" onClick={() => editor?.commands.focus()}>
                {label}
                {description ? <span className="fr-hint-text">{description}</span> : null}
            </span>
            <div className={clsx(classes.editor, !!error && classes.error)}>
                {editor ? (
                    <div className={classes.toolbar} role="toolbar" aria-label={`Mise en forme : ${label}`}>
                        <div className={classes.group}>
                            <Tool
                                label="Gras"
                                icon="fr-icon-bold"
                                active={editor.isActive('bold')}
                                onClick={() => editor.chain().focus().toggleBold().run()}
                            />
                            <Tool
                                label="Italique"
                                icon="fr-icon-italic"
                                active={editor.isActive('italic')}
                                onClick={() => editor.chain().focus().toggleItalic().run()}
                            />
                            <Tool
                                label="Souligné"
                                icon="fr-icon-underline"
                                active={editor.isActive('underline')}
                                onClick={() => editor.chain().focus().toggleUnderline().run()}
                            />
                            <Tool
                                label="Barré"
                                icon="fr-icon-strikethrough"
                                active={editor.isActive('strike')}
                                onClick={() => editor.chain().focus().toggleStrike().run()}
                            />
                            <Tool
                                label="Effacer la mise en forme"
                                icon="fr-icon-format-clear"
                                onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
                            />
                        </div>
                        <div className={classes.group}>
                            <Tool
                                label="Liste à puces"
                                icon="fr-icon-list-unordered"
                                active={editor.isActive('bulletList')}
                                onClick={() => editor.chain().focus().toggleBulletList().run()}
                            />
                            <Tool
                                label="Liste numérotée"
                                icon="fr-icon-list-ordered"
                                active={editor.isActive('orderedList')}
                                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                            />
                        </div>
                        <div className={classes.group}>
                            <Tool
                                label="Lien"
                                icon="fr-icon-link"
                                active={editor.isActive('link')}
                                onClick={() => setLinkFormShown((shown) => !shown)}
                            />
                            <Tool
                                label="Retirer le lien"
                                icon="fr-icon-link-unlink"
                                disabled={!editor.isActive('link')}
                                onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
                            />
                        </div>
                        <div className={classes.group}>
                            <Tool
                                label="Annuler"
                                icon="fr-icon-arrow-go-back-line"
                                disabled={!editor.can().undo()}
                                onClick={() => editor.chain().focus().undo().run()}
                            />
                            <Tool
                                label="Rétablir"
                                icon="fr-icon-arrow-go-forward-line"
                                disabled={!editor.can().redo()}
                                onClick={() => editor.chain().focus().redo().run()}
                            />
                        </div>
                    </div>
                ) : null}
                {editor && linkFormShown ? <LinkForm editor={editor} onDone={() => setLinkFormShown(false)} /> : null}
                <EditorContent editor={editor} className={classes.content} />
            </div>
            <FieldMessages id={`${id}-messages`} error={error} />
        </div>
    );
};

export default Component;
