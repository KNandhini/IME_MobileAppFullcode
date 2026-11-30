namespace IME.Infrastructure.Services;

public sealed class ChatUpdates
{
    private readonly object _gate = new();
    private readonly Dictionary<int, HashSet<TaskCompletionSource>> _listeners = new();

    public async Task<bool> WaitAsync(int memberId, CancellationToken cancellationToken)
    {
        var listener = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        lock (_gate)
        {
            if (!_listeners.TryGetValue(memberId, out var listeners))
            {
                listeners = new HashSet<TaskCompletionSource>();
                _listeners.Add(memberId, listeners);
            }
            listeners.Add(listener);
        }

        try
        {
            await listener.Task.WaitAsync(TimeSpan.FromSeconds(20), cancellationToken);
            return true;
        }
        catch (TimeoutException)
        {
            return false;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            return false;
        }
        finally
        {
            lock (_gate)
            {
                if (_listeners.TryGetValue(memberId, out var listeners) &&
                    listeners.Remove(listener) && listeners.Count == 0)
                {
                    _listeners.Remove(memberId);
                }
            }
        }
    }

    public void Notify(int memberId)
    {
        lock (_gate)
        {
            if (!_listeners.Remove(memberId, out var listeners)) return;
            foreach (var listener in listeners) listener.TrySetResult();
        }
    }
}
