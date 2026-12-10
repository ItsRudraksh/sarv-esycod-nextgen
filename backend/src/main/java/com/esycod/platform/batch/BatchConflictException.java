package com.esycod.platform.batch;

public class BatchConflictException extends RuntimeException {

    public BatchConflictException(String message) {
        super(message);
    }

    public BatchConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
