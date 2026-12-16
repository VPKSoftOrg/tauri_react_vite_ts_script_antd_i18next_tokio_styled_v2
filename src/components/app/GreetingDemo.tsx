import { invoke } from "@tauri-apps/api/core";
import { Button, Form, Input } from "antd";
import classNames from "classnames";
import * as React from "react";
import { styled } from "styled-components";
import reactLogo from "../../assets/react.svg";
import { useTranslate } from "../../localization/Localization";
import type { CommonProps } from "../Types";

/**
 * The props for the {@link GreetingDemo} component.
 */
type GreetingDemoProps = CommonProps;

/**
 * The demo page of the template, which calls the `greet` command of the backend.
 * `npm run init-template` removes this component unless `--keepDemo` is used.
 * @param param0 The component props: {@link GreetingDemoProps}.
 * @returns A component.
 */
let GreetingDemo = ({ className, id }: GreetingDemoProps) => {
    const [greetMsg, setGreetMsg] = React.useState("");
    const { translate } = useTranslate();

    const onFinish = React.useCallback(async (e: { greetName: string }) => {
        // Learn more about Tauri commands at https://v2.tauri.app/develop/calling-rust/
        if (e.greetName.trim().length > 0) {
            setGreetMsg(await invoke("greet", { name: e.greetName }));
        }
    }, []);

    return (
        <div
            id={id}
            className={classNames("GreetingDemo", className)}
        >
            <h1>Welcome to Tauri!</h1>

            <div className="row">
                <a
                    href="https://vitejs.dev"
                    target="_blank"
                    rel="noreferrer"
                >
                    <img
                        src="/vite.svg"
                        className="logo vite"
                        alt="Vite logo"
                    />
                </a>
                <a
                    href="https://tauri.app"
                    target="_blank"
                    rel="noreferrer"
                >
                    <img
                        src="/tauri.svg"
                        className="logo tauri"
                        alt="Tauri logo"
                    />
                </a>
                <a
                    href="https://reactjs.org"
                    target="_blank"
                    rel="noreferrer"
                >
                    <img
                        src={reactLogo}
                        className="logo react"
                        alt="React logo"
                    />
                </a>
            </div>

            <div className="row">
                <p>Click on the Tauri, Vite, and React logos to learn more.</p>
            </div>

            <Form
                className="row"
                onFinish={onFinish}
            >
                <Form.Item
                    name="greetName"
                    rules={[
                        {
                            required: true,
                            message: translate("enterNameHolder"),
                        },
                    ]}
                >
                    <Input id={`${id}-input`} />
                </Form.Item>
                <Form.Item
                    wrapperCol={{
                        offset: 8,
                        span: 16,
                    }}
                >
                    <Button
                        type="primary"
                        htmlType="submit"
                    >
                        Submit
                    </Button>
                </Form.Item>
            </Form>

            <div className="row">
                <p>{greetMsg}</p>
            </div>
        </div>
    );
};

GreetingDemo = styled(GreetingDemo)`
    display: contents;
    .logo {
        height: 6em;
        padding: 1.5em;
        will-change: filter;
        transition: 0.75s;
    }
    .row {
        display: flex;
        justify-content: center;
    }
`;

export { GreetingDemo };
