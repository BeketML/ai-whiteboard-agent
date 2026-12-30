import json


def close_and_parse_json(s: str):
    """Parse a JSON prefix by closing its open strings, arrays and objects.

    Returns None when the prefix cannot be completed that way, for example
    when it ends right after a key.
    """
    closers: list[str] = []
    in_string = False
    escaped = False

    for char in s:
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char == "{":
            closers.append("}")
        elif char == "[":
            closers.append("]")
        elif closers and char == closers[-1]:
            closers.pop()

    closed = s + ('"' if in_string else "") + "".join(reversed(closers))
    try:
        return json.loads(closed)
    except ValueError:
        return None
