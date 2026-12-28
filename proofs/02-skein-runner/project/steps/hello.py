import time

from skein import Result, then


@then("greet {name}", outputs={"greeting": str})
def greet(ctx, name):
    """Say hello to someone."""
    ctx.log.info("greeting %s", name)
    return Result(0, outputs={"greeting": f"Hello, {name}!"})


@then("greet {name} again", outputs={"greeting": str})
def greet_again(ctx, name):
    """Say hello a second time."""
    return Result(0, outputs={"greeting": f"Hello again, {name}!"})


@then("pause a moment")
def pause(ctx):
    """Wait, so that a follower has something to follow."""
    time.sleep(1.5)
    return Result(0)
