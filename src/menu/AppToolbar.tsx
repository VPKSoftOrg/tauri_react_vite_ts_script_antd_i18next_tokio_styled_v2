/*
MIT License

Copyright (c) 2024 Petteri Kautonen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import classNames from "classnames";
import * as React from "react";
import { styled } from "styled-components";
import type { CommonProps } from "../components/Types";
import { TooltipObjectButton } from "../components/wrappers/TooltipObjectButton";
import { darkModeMenuBackground, lightModeMenuBackground } from "../utilities/app/AntdConstants";

/**
 * The props for the {@link AppToolbar} component.
 */
type AppToolbarProps<T> = {
    toolBarItems: (ToolBarItem<T> | ToolBarSeparator)[];
    darkMode: boolean;
    onItemClick: (item: T) => void;
} & CommonProps;

/**
 * A component for the application toolbar for the PasswordKeeper.
 * @param param0 The component props {@link AppToolbarProps}.
 * @returns A component.
 */
let AppToolbar = <T,>({ className, id, toolBarItems, onItemClick }: AppToolbarProps<T>) => {
    const onClick = React.useCallback(
        (item: unknown) => {
            onItemClick(item as T);
        },
        [onItemClick]
    );

    return (
        <div
            id={id}
            className={classNames("AppToolbar", className)}
        >
            {toolBarItems.map((item, index) =>
                isToolBarSeparator(item) ? (
                    <span
                        key={index}
                        id={`${id}-separator-${index}`}
                        className="AppToolbar-separator"
                    />
                ) : (
                    <TooltipObjectButton
                        key={index}
                        id={`${id}-button-${index}`}
                        icon={item.icon}
                        tooltipTitle={item.tooltipTitle}
                        objectData={item.clickActionObject}
                        onClick={onClick}
                    />
                )
            )}
        </div>
    );
};

AppToolbar = styled(AppToolbar)`
    display: flex;
    flex-direction: row;
    gap: 4px;
    .AppToolbar-separator {
        width: 4px;
    }
    padding-bottom: 4px;
    background-color: ${props => (props.darkMode ? darkModeMenuBackground : lightModeMenuBackground)};
`;

/**
 * An item of the {@link AppToolbar} component.
 */
type ToolBarItem<T> = {
    icon: React.ReactNode;
    title: string;
    tooltipTitle: string;
    clickActionObject: T;
};

/** A separator between the {@link AppToolbar} items. */
type ToolBarSeparator = "|";

// A type guard for a toolbar separator.
const isToolBarSeparator = <T,>(item: ToolBarItem<T> | ToolBarSeparator): item is ToolBarSeparator => {
    return (item as ToolBarSeparator) === "|";
};

export type { ToolBarItem, ToolBarSeparator };
export { AppToolbar };
