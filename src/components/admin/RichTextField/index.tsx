import React from 'react';

import { Input } from '@mantine/core';
import { RichTextEditor } from '@mantine/tiptap';
import LinkExtension from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import classes from './index.module.scss';

interface ComponentProps {
    label: string;
    description?: React.ReactNode;
    initialContent: string;
    onChange: (html: string) => void;
    error?: React.ReactNode;
}

// Only what the API keeps: paragraphs, emphasis, lists and links (see aigle-api core/utils/html.py).
const Component: React.FC<ComponentProps> = ({ label, description, initialContent, onChange, error }) => {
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
        onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
    });

    return (
        <Input.Wrapper mt="md" label={label} description={description} error={error}>
            <RichTextEditor editor={editor} className={classes.editor}>
                <RichTextEditor.Toolbar>
                    <RichTextEditor.ControlsGroup>
                        <RichTextEditor.Bold />
                        <RichTextEditor.Italic />
                        <RichTextEditor.Underline />
                        <RichTextEditor.Strikethrough />
                        <RichTextEditor.ClearFormatting />
                    </RichTextEditor.ControlsGroup>
                    <RichTextEditor.ControlsGroup>
                        <RichTextEditor.BulletList />
                        <RichTextEditor.OrderedList />
                    </RichTextEditor.ControlsGroup>
                    <RichTextEditor.ControlsGroup>
                        <RichTextEditor.Link />
                        <RichTextEditor.Unlink />
                    </RichTextEditor.ControlsGroup>
                    <RichTextEditor.ControlsGroup>
                        <RichTextEditor.Undo />
                        <RichTextEditor.Redo />
                    </RichTextEditor.ControlsGroup>
                </RichTextEditor.Toolbar>
                <RichTextEditor.Content />
            </RichTextEditor>
        </Input.Wrapper>
    );
};

export default Component;
