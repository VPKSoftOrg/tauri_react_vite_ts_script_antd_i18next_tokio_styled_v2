/**
 * The common props for to be shared with among the components.
 */
type CommonProps = {
    /** The HTML class attribute. */
    className?: string;
    /** The HTML id attribute of the component's root element. Required, so that every rendered component can be found by its id. */
    id: string;
};

export type { CommonProps };
